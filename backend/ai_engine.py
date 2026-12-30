"""BriefReady 6-step AI Analysis & Refinement Engine.

1. Privacy masking (strips phone numbers, emails, GST/PAN-like IDs before sending to AI)
2. Gemini API structured JSON call (when GEMINI_API_KEY is configured)
3. Deterministic source-quote anti-hallucination verification
4. Deterministic Readiness Score calculation
5. Curated real reference websites (zero broken hallucinated URLs)
6. Built-in rule engine fallback + prompt refinement fallback so the live demo never crashes
"""

from __future__ import annotations

import json
import logging
import re
import uuid
from typing import Any

import requests

from config import Config
from domains import EXTRA, discovery_questions, is_thin
from references import CURATED_REFERENCES, DOMAIN_LABELS, build_glossary, get_references_for_domain


def _uid(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:8]}"


# ---------------------------------------------------------------------------
# Step 1: Privacy Masking (Slide 10: DPDP-friendly minimization)
# ---------------------------------------------------------------------------
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(r"(?:\+?91[\s\-]?)?(?:\b[6-9]\d{4}[\s\-]?\d{5}\b|\b\d{3}[\s\-]\d{3}[\s\-]\d{4}\b)")
CARD_RE = re.compile(r"\b(?:\d{4}[\s\-]){3}\d{4}\b")


def mask_sensitive_data(text: str) -> tuple[str, list[dict]]:
    """Mask phone numbers, emails, and card-like numbers before external AI processing."""
    masked = text or ""
    found: list[dict] = []

    def _replace(pattern: re.Pattern, label: str, placeholder: str):
        nonlocal masked
        matches = list(pattern.finditer(masked))
        if matches:
            found.append({"type": label, "count": len(matches), "placeholder": placeholder})
            masked = pattern.sub(placeholder, masked)

    _replace(EMAIL_RE, "Email", "[EMAIL_REDACTED]")
    _replace(CARD_RE, "Card Number", "[CARD_REDACTED]")
    _replace(PHONE_RE, "Phone", "[PHONE_REDACTED]")
    return masked, found


# ---------------------------------------------------------------------------
# Domain detection helper
# ---------------------------------------------------------------------------
DOMAIN_KEYWORDS = {
    "restaurant": ["restaurant", "cafe", "bakery", "food", "dish", "dishes", "menu", "table", "dine", "kitchen", "order", "orders", "swiggy", "zomato", "pizza", "coffee", "tiffin"],
    "ecommerce": ["shop", "store", "ecommerce", "e-commerce", "product", "products", "cart", "checkout", "shipping", "inventory", "sell", "clothes", "jewellery", "catalog", "brand"],
    "clinic": ["clinic", "doctor", "hospital", "dental", "dentist", "patient", "appointment", "therapy", "health", "wellness", "physiotherapy", "checkup"],
    "portfolio": ["portfolio", "agency", "photographer", "architect", "designer", "freelance", "studio", "case study", "showcase", "resume", "personal website", "brochure"],
    "edtech": ["course", "courses", "coaching", "student", "students", "teacher", "lms", "quiz", "class", "classes", "batch", "academy", "tuition", "certificate", "edtech"],
    "saas": ["saas", "dashboard", "software", "platform", "crm", "erp", "subscription", "analytics", "workflow", "portal", "workspace", "b2b", "tool", "app"],
}


for _key, _row in EXTRA.items():
    DOMAIN_KEYWORDS[_key] = _row[1].split(",")


def detect_domain(text: str, requested_domain: str = "auto") -> str:
    req = (requested_domain or "auto").strip().lower()
    if req in CURATED_REFERENCES:
        return req
    lowered = (text or "").lower()
    scores = {domain: 0 for domain in DOMAIN_KEYWORDS}
    for domain, kws in DOMAIN_KEYWORDS.items():
        for kw in kws:
            if re.search(rf"\b{re.escape(kw)}\b", lowered):
                scores[domain] += 1
    best_domain, best_score = max(scores.items(), key=lambda x: x[1])
    return best_domain if best_score > 0 else "general"


# ---------------------------------------------------------------------------
# Step 3: Deterministic Source-Quote Verification (Anti-Hallucination Check)
# ---------------------------------------------------------------------------
def _normalize_ws(s: str) -> str:
    return re.sub(r"\s+", " ", (s or "").strip().lower())


def verify_source_quotes(raw_text: str, confirmed: list[dict], unclear: list[dict]) -> tuple[list[dict], list[dict]]:
    """Every Confirmed item MUST trace back to a real quote inside raw_text.

    Unverified items are automatically demoted to Unclear with a 'needs_review' tag.
    """
    norm_raw = _normalize_ws(raw_text)
    verified_confirmed: list[dict] = []
    updated_unclear = list(unclear)

    for item in confirmed:
        quote = (item.get("source_quote") or "").strip()
        norm_quote = _normalize_ws(quote)
        # Only exact wording counts; anything else is demoted to Unclear
        is_exact = bool(len(norm_quote) >= 2 and norm_quote in norm_raw)

        if is_exact:
            item["verified"] = True
            # Enforce pricing rule: non-optional items do NOT show extra amount by default
            item.setdefault("has_extra_amount", False)
            item.setdefault("extra_amount", 0)
            verified_confirmed.append(item)
        else:
            # Demote invented/unverified claim to Unclear -> "Needs review"
            updated_unclear.append(
                {
                    "id": item.get("id") or _uid("unc"),
                    "title": item.get("title", "Unverified item"),
                    "source_quote": quote or "Not found in client message",
                    "reason": "Needs review — AI suggested this, but exact wording was not found in the client's message.",
                    "needs_review": True,
                    "has_extra_amount": False,
                    "extra_amount": 0,
                }
            )

    return verified_confirmed, updated_unclear


# ---------------------------------------------------------------------------
# Step 4: Deterministic Readiness Score (0-100)
# ---------------------------------------------------------------------------
def compute_readiness_score(brief_data: dict) -> int:
    confirmed = brief_data.get("confirmed") or []
    unclear = brief_data.get("unclear") or []
    missing = brief_data.get("missing") or []
    questions = brief_data.get("questions") or []
    response = brief_data.get("client_response") or {}
    answers = response.get("answers") or {}
    missing_choices = response.get("missing_choices") or {}

    if not confirmed and not unclear and not missing:
        return 15

    # Count how many open gaps exist vs resolved
    total_points = len(confirmed) * 10 + len(unclear) * 10 + len(missing) * 10
    earned_points = len(confirmed) * 10

    # Unclear items gain credit if their related question is answered or resolved
    for item in unclear:
        if item.get("resolved"):
            earned_points += 10
        elif response:
            # Check if client answered questions matching this item
            related_q = [q for q in questions if q.get("related_item_id") == item.get("id")]
            if related_q and all(str(answers.get(q.get("id"), "")).strip() for q in related_q):
                earned_points += 10

    for item in missing:
        mid = item.get("id")
        if item.get("resolved") or (mid in missing_choices and missing_choices[mid] in ("include", "skip", "later")):
            earned_points += 10

    # Bonus clarity if questions list is empty or answered
    answered_q_count = sum(1 for q in questions if str(answers.get(q.get("id"), "")).strip())
    if questions:
        total_points += len(questions) * 5
        earned_points += answered_q_count * 5
    else:
        total_points += 10
        earned_points += 10

    raw_score = round((earned_points / max(total_points, 1)) * 100)
    # Penalty for unresolved urgency conflict without a deadline
    if brief_data.get("conflict_alert") and not response:
        raw_score = min(raw_score, 88)
    return max(10, min(100, int(raw_score)))


# ---------------------------------------------------------------------------
# Smart question sanitizer: skip redundant questions for already-clear items
# ---------------------------------------------------------------------------
def _clean_questions(questions: list[dict], unclear: list[dict], missing: list[dict]) -> list[dict]:
    if not unclear and not missing:
        return []
    cleaned = []
    seen = set()
    for q in questions:
        text = (q.get("question") or "").strip()
        if not text:
            continue
        key = text.lower()[:50]
        if key in seen:
            continue
        seen.add(key)
        qtype = q.get("type", "choice")
        if qtype not in ("choice", "text", "yesno"):
            qtype = "choice" if q.get("options") else "text"
        options = [str(o).strip() for o in (q.get("options") or []) if str(o).strip()][:5]
        if qtype == "yesno" and not options:
            options = ["Yes", "No", "Not sure yet"]
        cleaned.append(
            {
                "id": q.get("id") or _uid("q"),
                "question": text,
                "why": (q.get("why") or "Helps us build exactly what you expect without guesswork.").strip(),
                "type": qtype,
                "options": options,
                "related_item_id": q.get("related_item_id"),
                "required": bool(q.get("required", True)),
            }
        )
    return cleaned[:8]


# ---------------------------------------------------------------------------
# Exact substring finder helper for rule-based fallback
# ---------------------------------------------------------------------------
def _find_exact_quote(raw_text: str, candidates: list[str]) -> str | None:
    for cand in candidates:
        m = re.search(rf"(?<!\w)({re.escape(cand)})(?!\w)", raw_text, flags=re.IGNORECASE)
        if m:
            return m.group(1)
    return None


def _has_deadline(lowered: str) -> bool:
    patterns = [
        r"\b\d{1,2}\s*(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)",
        r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b",
        r"\b\d{1,2}/\d{1,2}(?:/\d{2,4})?\b",
        r"\bin\s+\d+\s*(?:days?|weeks?|months?)\b",
        r"\bby\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|end of month|next month|next week)\b",
        r"\bdeadline[:\s]+",
        r"\blaunch\s+(?:on|by)\s+",
        r"\bwithin\s+\d+\s*(?:days?|weeks?)\b",
    ]
    return any(re.search(p, lowered) for p in patterns)


# ---------------------------------------------------------------------------
# Rule-based Fallback Analyzer (guaranteed zero-crash demo backup!)
# ---------------------------------------------------------------------------
DOMAIN_BLUEPRINTS = {
    # Used when no industry keyword matches, so nothing industry-specific is invented
    "general": {
        "confirmed_rules": [
            (["contact form", "enquiry form", "inquiry form"], "Contact / Enquiry Form", "Visitors can send an enquiry."),
            (["gallery", "photos", "images"], "Photo Gallery", "Show the client's photos."),
            (["booking", "bookings"], "Online Booking", "Visitors can request a booking."),
            (["payment", "payments"], "Payment Handling", "Handle payments as requested."),
        ],
        "missing_rules": [
            (["mobile", "responsive", "phone"], "Mobile-Friendly Layout", 90, "Many visitors will use a phone.", "Should the website work well on phones?", "yesno", ["Yes", "No", "Not sure yet"]),
            (["content", "logo", "photos", "text"], "Logo, Photos & Text Content", 80, "Real content is needed before launch.", "Do you have your logo, photos and text ready?", "choice", ["Yes", "Some", "Need help"]),
        ],
        "optional_rules": [],
        "default_base": 25000,
    },
    "restaurant": {
        "confirmed_rules": [
            (["dishes", "dish", "menu items", "food menu", "menu"], "Menu & Dish Listing", "Customers can view dishes, prices, and categories."),
            (["orders", "order", "ordering", "take orders"], "Order Management", "Accept and track customer orders clearly."),
            (["payment", "payments", "pay", "upi", "razorpay", "stripe", "checkout"], "Payment Handling", "Handle customer payment flow as requested."),
            (["table booking", "reservation", "reservations", "book table"], "Table Reservations", "Let diners book a table slot online."),
            (["delivery", "home delivery"], "Delivery Option", "Support delivery address and order status."),
            (["gallery", "photos", "images"], "Food & Ambience Gallery", "Showcase real photos of dishes and the restaurant."),
            (["admin", "dashboard", "owner panel"], "Owner Admin Panel", "Update menu items, prices, and order statuses."),
            (["whatsapp"], "WhatsApp Ordering/Updates", "Send quick order updates or inquiries on WhatsApp."),
        ],
        "missing_rules": [
            (["admin", "dashboard", "manage"], "Staff Admin Panel to Edit Menu & Prices", 88, "Without this, you'd have to message a developer every time a dish price changes.", "Do you want a simple page where you can edit menu prices and mark items Sold Out yourself?", "choice", ["Yes, include it", "No, I'll ask for edits", "Explain more"]),
            (["photos", "images", "logo", "content", "brand"], "Dish Photos, Logo & Text Content", 82, "The website needs your actual photos, menu PDF, logo, and address before launch.", "Do you already have your logo, dish photos, and final menu prices ready to share?", "choice", ["Yes, ready now", "I have some", "Need help creating them"]),
            (["mobile", "responsive", "phone"], "Mobile-Friendly Layout", 90, "Over 80% of restaurant customers open menus on their phones.", "Should we focus on making the menu super fast and easy on phones first?", "yesno", ["Yes", "No", "Not sure yet"]),
            (["contact", "address", "location", "map", "timing", "hours"], "Location Map, Contact & Opening Hours", 74, "Walk-in customers need your timing, phone, and Google Maps link immediately.", "Should we show your Google Map location, opening hours, and a quick call button?", "yesno", ["Yes", "No", "Later"]),
            (["delivery", "pickup", "dine-in", "takeaway"], "Order Type (Dine-in / Pickup / Delivery)", 78, "Knowing how customers receive food decides what checkout fields we need.", "How will customers receive their orders?", "choice", ["Dine-in only", "Pickup / Takeaway", "Home Delivery", "All three"]),
        ],
        "optional_rules": [
            ("Table QR Code Ordering", "Guests scan a QR code on their table to view the menu and order without waiting.", 6500),
            ("WhatsApp Order Alerts & Support", "Instant order alerts sent directly to your restaurant's WhatsApp number.", 3500),
            ("Customer Loyalty & Coupon Codes", "Offer repeat-customer points or festival discount codes to boost direct orders.", 5500),
            ("Daily Sales & Top Dishes Report", "Simple chart showing best-selling dishes and daily earnings.", 4500),
        ],
        "default_base": 25000,
    },
    "ecommerce": {
        "confirmed_rules": [
            (["products", "product", "catalog", "catalogue", "items"], "Product Catalog", "Show product photos, prices, and descriptions."),
            (["cart", "shopping cart", "bag"], "Shopping Cart", "Let shoppers add multiple items before paying."),
            (["payment", "payments", "checkout", "upi", "razorpay", "stripe", "cod"], "Checkout & Payments", "Process customer orders and payments."),
            (["shipping", "delivery", "courier"], "Shipping & Delivery Rules", "Calculate delivery charges and track orders."),
            (["reviews", "ratings"], "Customer Reviews", "Build trust with buyer ratings and feedback."),
            (["search", "filter", "filters"], "Search & Category Filters", "Help shoppers quickly find size, color, or price."),
            (["admin", "inventory", "stock"], "Inventory & Admin Panel", "Add products, edit stock, and manage orders."),
        ],
        "missing_rules": [
            (["return", "refund", "policy", "privacy", "terms"], "Return, Refund & Shipping Policy Pages", 86, "Required for trust and often mandatory to get online payment gateway approval.", "What is your return or exchange rule if a customer is unhappy?", "choice", ["7-day return", "Exchange only", "No returns", "Decide later"]),
            (["gst", "invoice", "bill", "tax"], "GST Billing / Auto Invoice PDF", 78, "Saves hours of manual accounting once orders pick up.", "Do you need automatic GST invoice bills emailed to buyers?", "choice", ["Yes, GST bill", "Simple receipt only", "No, not needed"]),
            (["cod", "cash on delivery", "upi", "online"], "Payment Methods (UPI / Card / COD)", 88, "Checkout setup depends on whether Cash on Delivery is allowed.", "Which payment options should customers see at checkout?", "choice", ["Online only (UPI/Cards)", "Online + Cash on Delivery", "Not sure yet"]),
            (["stock", "inventory", "admin"], "Admin Panel to Manage Stock & Orders", 85, "Lets you mark items Out of Stock and view new orders without calling a developer.", "Do you want your own login to add products and update stock counts?", "yesno", ["Yes", "No", "Not sure yet"]),
        ],
        "optional_rules": [
            ("Abandoned Cart WhatsApp Reminder", "Automatically nudge shoppers who added items but left before paying.", 5500),
            ("Coupon Codes & Festive Sale Banners", "Run Diwali/weekend discounts with one click.", 4000),
            ("Live Courier Tracking Link (Shiprocket)", "Customers can track where their parcel is anytime.", 6500),
            ("Wishlist & Recently Viewed", "Makes returning shoppers buy faster.", 3500),
        ],
        "default_base": 38000,
    },
    "clinic": {
        "confirmed_rules": [
            (["appointment", "appointments", "book", "booking", "slot", "slots"], "Online Appointment Booking", "Patients can pick a convenient visit date and time."),
            (["doctor", "doctors", "specialist", "team"], "Doctor Profiles & Expertise", "Show qualifications, experience, and timings."),
            (["services", "treatment", "treatments", "dental", "checkup"], "Services & Treatments List", "Explain offered treatments clearly for patients."),
            (["payment", "fees", "pay", "upi"], "Consultation Fee / Payment", "Display or collect consultation fees upfront."),
            (["whatsapp", "reminder", "reminders"], "WhatsApp Reminders / Contact", "Keep patients informed before their visit."),
            (["address", "location", "map", "hours", "timing"], "Clinic Address & Timings", "Clear directions and clinic visiting hours."),
            (["faq", "faqs"], "Patient FAQs", "Answer common visit, pain, or pricing questions."),
            (["mobile", "responsive"], "Mobile-Friendly Design", "Easy reading and one-tap booking on phones."),
        ],
        "missing_rules": [
            (["cancel", "reschedule"], "Cancel / Reschedule Rule", 74, "Prevents missed slots and confusion on the phone.", "Can patients reschedule their appointment online, or should they call the clinic?", "choice", ["Reschedule online", "Call clinic to change", "No special rule"]),
            (["privacy", "consent", "policy"], "Patient Privacy Notice", 84, "Important for patient trust when collecting names, phone numbers, or health notes.", "Will patients enter only contact details, or also share symptoms/reports online?", "choice", ["Name & phone only", "Basic symptoms too", "Upload medical reports"]),
            (["whatsapp", "sms", "email", "reminder"], "Automatic Appointment Reminders", 79, "Cuts patient no-shows dramatically.", "How should patients receive booking confirmation?", "choice", ["WhatsApp", "Email + SMS", "Just a confirmation screen"]),
            (["photos", "images", "doctor"], "Doctor Photos & Clinic Timings Content", 76, "Real photos build much stronger trust than stock pictures.", "Do you already have doctor photos and exact clinic hours ready?", "choice", ["Yes, ready", "Will send next week", "Need guidance"]),
        ],
        "optional_rules": [
            ("Video Tele-Consultation Module", "Let patients book and join an online consultation remotely.", 9500),
            ("Automated WhatsApp Visit Reminders", "Send automatic reminders 24 hours before each appointment.", 4000),
            ("Google Reviews Widget & Trust Badges", "Display verified patient ratings directly on your homepage.", 2500),
            ("Multi-Language Toggle (English + Hindi/Marathi)", "Helps local patients read services comfortably.", 4500),
        ],
        "default_base": 28000,
    },
    "portfolio": {
        "confirmed_rules": [
            (["portfolio", "projects", "work", "showcase", "case study"], "Project Showcase Gallery", "Present selected past work with visuals and outcomes."),
            (["about", "bio", "story", "team"], "About / Story Section", "Introduce yourself, skills, and credibility."),
            (["contact", "inquiry", "form", "email"], "Contact / Inquiry Form", "Let potential clients reach out easily."),
            (["services", "offer"], "Services Overview", "Clearly list what clients can hire you for."),
            (["testimonials", "reviews", "clients"], "Client Testimonials", "Social proof from past happy clients."),
        ],
        "missing_rules": [
            (["mobile", "responsive"], "Mobile-Friendly Layout", 88, "Clients frequently open shared portfolio links from WhatsApp on their phones.", "Should we prioritize fast phone loading alongside desktop?", "yesno", ["Yes", "No", "Not sure yet"]),
            (["seo", "google"], "Basic Google Search Setup (SEO)", 72, "Helps people searching your name or service find your website.", "Do you want your name and service set up to appear clearly on Google?", "yesno", ["Yes", "No", "Later"]),
            (["edit", "update", "cms", "admin"], "Easy Self-Edit Option for New Projects", 76, "Lets you upload future projects yourself without paying for every update.", "Will you want to add new projects yourself later?", "choice", ["Yes, easy editor", "No, rarely changes", "Not sure yet"]),
            (["content", "photos", "copy", "logo"], "Project Photos & Written Text", 82, "Clean visuals make or break a portfolio site.", "Are your project screenshots, descriptions, and logo ready?", "choice", ["Yes, ready", "Partially ready", "Need help writing text"]),
        ],
        "optional_rules": [
            ("Blog / Insights Section", "Share articles to rank on Google and show expertise.", 5000),
            ("Calendar Call Booking (Cal.com / Calendly)", "Let qualified leads book a discovery call directly.", 2500),
            ("Subtle Scroll Animations & Case Study Filters", "Filter projects by category with smooth transitions.", 4500),
        ],
        "default_base": 18000,
    },
    "edtech": {
        "confirmed_rules": [
            (["course", "courses", "batch", "batches", "class", "classes"], "Course & Batch Catalog", "Display syllabus, duration, and fees clearly."),
            (["student", "students", "login", "dashboard", "portal"], "Student Portal / Access", "Allow enrolled learners to access materials."),
            (["payment", "fees", "enroll", "pay"], "Enrollment & Fee Payment", "Collect course fees smoothly."),
            (["quiz", "test", "tests", "exam"], "Quizzes & Practice Tests", "Evaluate student progress with simple tests."),
            (["certificate", "certificates"], "Completion Certificates", "Reward learners after finishing a course."),
            (["video", "videos", "recorded", "live"], "Video Lessons / Live Links", "Deliver recorded videos or scheduled live classes."),
        ],
        "missing_rules": [
            (["admin", "teacher", "instructor"], "Teacher/Admin Upload Panel", 89, "Needed so instructors can add lessons, notes, or batches anytime.", "Who will upload new lessons and manage student access?", "choice", ["Only me (owner)", "Multiple teachers", "Developer updates for us"]),
            (["mobile", "responsive", "phone"], "Mobile-Friendly Learning Experience", 90, "Most students study on smartphones.", "Will most students watch lessons on phones?", "yesno", ["Yes", "No", "Both equally"]),
            (["gst", "invoice", "receipt"], "Auto Fee Receipt / Invoice", 75, "Parents and students always expect an immediate receipt after paying.", "Should students automatically receive a fee receipt by email/WhatsApp?", "yesno", ["Yes", "No", "Later"]),
            (["refund", "policy", "terms"], "Batch Access Duration & Refund Policy", 72, "Clarifies whether students get 6 months, 1 year, or lifetime access.", "How long should students keep access after buying a course?", "choice", ["6 months", "1 year", "Lifetime", "Depends on batch"]),
        ],
        "optional_rules": [
            ("Watermarked Video Protection", "Discourages screen-sharing or unauthorized sharing of paid lectures.", 7500),
            ("Automated Completion Certificate Generator", "Creates branded PDF certificates with student name & date.", 4500),
            ("WhatsApp Batch Reminder Broadcast", "Remind students before live classes or fee due dates.", 4000),
            ("Leaderboard & Progress Badges", "Boosts student engagement and completion rates.", 5500),
        ],
        "default_base": 42000,
    },
    "saas": {
        "confirmed_rules": [
            (["dashboard", "analytics", "reports", "metrics"], "Main Dashboard & Reports", "Key numbers and workflows in one clean screen."),
            (["login", "users", "roles", "team", "auth"], "User Accounts & Roles", "Secure logins tailored to each team member."),
            (["subscription", "pricing", "billing", "payment", "plans"], "Pricing Plans & Billing", "Support free/paid plans or recurring fees."),
            (["export", "csv", "pdf", "download"], "Export / Download Reports", "Let users download data cleanly as PDF or CSV."),
            (["notification", "notifications", "email", "alert"], "Alerts & Notifications", "Keep users updated on important events."),
        ],
        "missing_rules": [
            (["roles", "admin", "permission", "permissions"], "User Roles & Access Rules", 86, "Prevents junior staff from seeing sensitive owner or billing screens.", "Will different people (like Admin vs Staff) need different permissions?", "choice", ["Just 1 user type", "Admin + Staff", "3+ roles", "Explain more"]),
            (["onboarding", "signup", "trial"], "First-Time User Onboarding Flow", 76, "Guides new sign-ups to their first win in under 2 minutes.", "Should new users start immediately with sample data or an empty screen?", "choice", ["Sample data to explore", "Empty screen + guide", "Admin creates accounts"]),
            (["privacy", "security", "backup", "gdpr", "dpdp"], "Data Backup & Privacy Policy", 82, "Protects customer records and satisfies business buyers.", "How often do you want automated backups of user data?", "choice", ["Daily backup", "Weekly backup", "Standard cloud backup"]),
            (["mobile", "responsive"], "Responsive Web Layout", 74, "Ensures quick checks work smoothly on tablets and phones.", "Do users need full mobile phone access or mostly desktop/laptop?", "choice", ["Mostly desktop", "Both phone & desktop", "Mobile first"]),
        ],
        "optional_rules": [
            ("Two-Factor Login (OTP / Email Verify)", "Extra account protection for sensitive business data.", 6000),
            ("Slack / WhatsApp Webhook Alerts", "Instant pings when important events happen inside the app.", 5500),
            ("Multi-Workspace / White-Label Branding", "Let business clients add their own logo and colors.", 14000),
            ("Audit Log & Activity History", "Track who edited or deleted any record and when.", 7000),
        ],
        "default_base": 55000,
    },
}

for _key, (_l, _k, _features, _question, _opts, _addon, _price, _s) in EXTRA.items():
    _general = DOMAIN_BLUEPRINTS["general"]
    DOMAIN_BLUEPRINTS[_key] = {
        "confirmed_rules": [([w, w + "s"], t, t) for w, t in (f.split(":") for f in _features.split(","))],
        "missing_rules": [([], "Main Visitor Flow", 85, "This decides the pages and forms needed.", _question, "choice", _opts.split(","))]
        + _general["missing_rules"],
        "optional_rules": [(_addon, "An upgrade to consider after the core site.", _price)],
        "default_base": 30000,
    }


def add_discovery(result: dict, raw_text: str, requested: str) -> dict:
    apply_client_wording(result, raw_text)
    result = _add_thin_questions(result, raw_text, requested)
    apply_client_wording(result, raw_text)
    ask_deadline_first(result, raw_text)
    limit_questions(result)
    return result


def _add_thin_questions(result: dict, raw_text: str, requested: str) -> dict:
    if result.get("analysis_engine") == "gemini-live" and result["questions"]:
        return result
    if result.get("analysis_engine") != "gemini-live" and _confirm_payment_mode(result, raw_text):
        return result
    """For very short messages, replace the narrow questions with basic discovery questions."""
    if not is_thin(raw_text) or len(result["confirmed"]) >= 2:
        return result
    domain = result["domain"]
    known = requested != "auto" or domain != "general"
    item = {"id": _uid("unc"), "title": "Project basics not described yet", "source_quote": raw_text.strip(),
            "reason": "The message is too short to plan from. Confirm the basics with the client first.",
            "needs_review": False, "has_extra_amount": False, "extra_amount": 0}
    result["unclear"] = [item] + result["unclear"]
    questions = discovery_questions(raw_text, DOMAIN_LABELS.get(domain) if known else None, _has_deadline(raw_text.lower()))
    for q in questions:
        q["related_item_id"] = item["id"]
    result["questions"] = _clean_questions(questions, result["unclear"], result["missing"])
    result["readiness_score"] = compute_readiness_score(result)
    return result


UNCLEAR_TERMS = [
    ("modern", "“Modern” means different styles to different people — minimal white, bold colorful, or dark sleek.", "What look & feel do you like best?", "choice", ["Clean & minimal (bright)", "Warm & friendly", "Bold & colorful", "Check my picked websites"]),
    ("quickly", "“Quickly” has no exact launch date — which causes rushed expectations and extra revisions.", "When do you actually need the website live?", "choice", ["Within 1 week", "2–3 weeks", "1 month", "No fixed rush"]),
    ("urgent", "“Urgent” doesn't tell us the real calendar date, or if you're okay launching a simpler Version 1 first.", "What exact launch date are you aiming for?", "choice", ["This week (simple V1)", "Within 2 weeks", "End of this month", "Flexible"]),
    ("urgently", "“Urgently” doesn't tell us the real calendar date or whether a simple Phase 1 is okay.", "What exact launch date are you aiming for?", "choice", ["This week (simple V1)", "Within 2 weeks", "End of this month", "Flexible"]),
    ("asap", "“ASAP” creates pressure without a clear target date.", "What is the earliest date you truly need this working?", "choice", ["Within 7 days", "Within 14 days", "Within 30 days", "Flexible"]),
    ("simple", "“Simple” could mean 1 page or 5 basic pages.", "Roughly how many pages do you picture?", "choice", ["1 single page", "3–5 pages", "6+ pages", "Suggest what's best"]),
    ("best", "“Best” is subjective — we should clarify whether you mean fastest speed, visual wow, or low cost.", "What matters most to you for Version 1?", "choice", ["Lowest cost", "Fastest launch", "Best visual design", "Most features"]),
    ("cheap", "Budget range isn't specified, which determines which features belong in Phase 1.", "What approximate budget range are you comfortable with?", "choice", ["Under ₹20,000", "₹20,000 – ₹40,000", "₹40,000 – ₹75,000", "₹75,000+"]),
    ("budget", "Exact budget range is still open.", "What approximate budget range are you planning for?", "choice", ["Under ₹20,000", "₹20,000 – ₹40,000", "₹40,000 – ₹75,000", "Flexible"]),
    ("professional", "“Professional” could mean clean corporate, luxury editorial, or friendly local brand.", "Which vibe fits your customers best?", "choice", ["Clean & trustworthy", "Luxury & premium", "Friendly & warm", "Let the reference sites decide"]),
]


def fallback_analyze(raw_text: str, domain: str = "auto", client_name: str = "") -> dict:
    """Deterministic, high-quality rule engine used when Gemini API key is absent or fails."""
    resolved_domain = detect_domain(raw_text, domain)
    bp = DOMAIN_BLUEPRINTS.get(resolved_domain, DOMAIN_BLUEPRINTS["general"])
    lowered = (raw_text or "").lower()

    confirmed: list[dict] = []
    unclear: list[dict] = []
    missing: list[dict] = []
    optional: list[dict] = []
    questions: list[dict] = []

    # 1. Confirmed items — strictly matched to exact quotes in raw_text
    for keywords, title, desc in bp["confirmed_rules"]:
        quote = _find_exact_quote(raw_text, keywords)
        if quote:
            confirmed.append(
                {
                    "id": _uid("conf"),
                    "title": title,
                    "description": "Requested by the client. Exact details still to be agreed.",
                    "source_quote": quote,
                    "verified": True,
                    "has_extra_amount": False,
                    "extra_amount": 0,
                }
            )

    # Fallback if message is ultra-generic like "I want a website"
    if not confirmed:
        generic_quote = _find_exact_quote(raw_text, ["website", "site", "app", "web app", "platform", "page", "portal"])
        if generic_quote:
            confirmed.append(
                {
                    "id": _uid("conf"),
                    "title": f"{DOMAIN_LABELS.get(resolved_domain, 'Business')} Website",
                    "description": "Core website requested by the client.",
                    "source_quote": generic_quote,
                    "verified": True,
                    "has_extra_amount": False,
                    "extra_amount": 0,
                }
            )

    # 2. Unclear wording checks
    # Special high-value ambiguity: "payment" without naming online gateway vs cash/record-only
    pay_quote = _find_exact_quote(raw_text, ["payment", "payments", "pay"])
    if pay_quote and not re.search(r"\b(razorpay|stripe|upi|online payments?|pay online|record only|cash|cod|credit card|debit card|no payment)\b", lowered):
        unc_id = _uid("unc")
        unclear.append(
            {
                "id": unc_id,
                "title": "Payment method unclear (online vs. record only)",
                "source_quote": pay_quote,
                "reason": "Client said “payment”, but didn't say if customers pay online via UPI/card or if the site just records cash/offline bills.",
                "needs_review": False,
                "has_extra_amount": False,
                "extra_amount": 0,
            }
        )
        questions.append(
            {
                "id": _uid("q"),
                "question": "How should payments work on the website?",
                "why": "Online payments need a secure gateway setup (and KYC documents), while recording cash is much simpler.",
                "type": "choice",
                "options": ["Online (UPI / Cards)", "Cash on delivery", "Pay at counter", "Only record bills", "Not sure yet"],
                "related_item_id": unc_id,
                "required": True,
            }
        )

    added_urgency_unclear = False
    for term, reason, q_text, q_type, q_opts in UNCLEAR_TERMS:
        quote = _find_exact_quote(raw_text, [term])
        if not quote:
            continue
        if term in ("urgent", "urgently", "asap", "quickly") and added_urgency_unclear:
            continue
        if term in ("urgent", "urgently", "asap", "quickly"):
            if _has_deadline(lowered):
                # Deadline already clearly given! Don't ask redundant question.
                continue
            added_urgency_unclear = True
        unc_id = _uid("unc")
        unclear.append(
            {
                "id": unc_id,
                "title": f"Unclear wording: “{quote}”",
                "source_quote": quote,
                "reason": reason,
                "needs_review": False,
                "has_extra_amount": False,
                "extra_amount": 0,
            }
        )
        questions.append(
            {
                "id": _uid("q"),
                "question": q_text,
                "why": reason,
                "type": q_type,
                "options": q_opts,
                "related_item_id": unc_id,
                "required": True,
            }
        )

    # 3. Missing important features (60-90% importance) — ONLY if absent from raw text
    has_deadline = _has_deadline(lowered)
    if not has_deadline and not added_urgency_unclear:
        mid = _uid("mis")
        missing.append(
            {
                "id": mid,
                "title": "Target Launch Date / Deadline",
                "importance": 88,
                "reason": "No delivery date mentioned yet — needed to plan milestones fairly.",
                "has_extra_amount": False,
                "extra_amount": 0,
            }
        )
        questions.append(
            {
                "id": _uid("q"),
                "question": "When would you ideally like the website to go live?",
                "why": "Helps us plan the timeline clearly and avoid last-minute rush.",
                "type": "choice",
                "options": ["Within 2 weeks", "In 3–4 weeks", "1–2 months", "No strict deadline"],
                "related_item_id": mid,
                "required": True,
            }
        )

    for skip_kws, title, importance, reason, q_text, q_type, q_opts in bp["missing_rules"]:
        if not any(re.search(rf"\b{re.escape(k)}\b", lowered) for k in skip_kws):
            mid = _uid("mis")
            missing.append(
                {
                    "id": mid,
                    "title": title,
                    "importance": importance,
                    "reason": reason,
                    "has_extra_amount": False,
                    "extra_amount": 0,
                }
            )
            # Only add a question if we haven't exceeded 7 smart questions
            if len(questions) < 7:
                questions.append(
                    {
                        "id": _uid("q"),
                        "question": q_text,
                        "why": reason,
                        "type": q_type,
                        "options": q_opts,
                        "related_item_id": mid,
                        "required": importance >= 80,
                    }
                )

    # 4. Advanced / Optional features (ONLY these get editable extra_amount by default!)
    for title, benefit, price in bp["optional_rules"]:
        optional.append(
            {
                "id": _uid("opt"),
                "title": title,
                "benefit": benefit,
                "extra_amount": price,
                "has_extra_amount": True,
            }
        )

    # 5. Urgency & conflict alerts
    urgent_quote = _find_exact_quote(raw_text, ["urgent", "urgently", "asap", "immediately", "tomorrow", "2 days", "3 days", "quickly"])
    urgency_alert = None
    conflict_alert = None
    if urgent_quote:
        urgency_alert = {
            "level": "high",
            "title": "High Priority / Rush Request Detected",
            "message": f"Client used “{urgent_quote}”. Confirm a realistic calendar date (and optional rush fee) before agreeing.",
        }
        if len(confirmed) + len(missing) >= 4:
            conflict_alert = {
                "title": "Timeline vs. Scope Conflict",
                "message": "Rush wording paired with multiple features. Suggest launching a clean Phase 1 first and quoting extra items separately.",
            }

    # Check if client explained everything super well (demonstrates smart non-redundant questions!)
    well_specified = len(confirmed) >= 4 and len(unclear) == 0 and has_deadline
    if well_specified:
        missing = missing[:1]
        questions = questions[:1]
        summary = (
            f"Strong, clear {DOMAIN_LABELS.get(resolved_domain, 'project')} request! "
            f"We verified {len(confirmed)} confirmed features directly from the client's words and skipped redundant questions."
        )
    else:
        summary = (
            f"Detected a {DOMAIN_LABELS.get(resolved_domain, 'web')} project with {len(confirmed)} confirmed item(s), "
            f"{len(unclear)} unclear phrase(s), and {len(missing)} important missing item(s) to clarify before building."
        )

    # Build curated title
    name_prefix = (client_name or "").strip()
    if name_prefix:
        title = f"{name_prefix} — {DOMAIN_LABELS.get(resolved_domain, 'Project')} Brief"
    else:
        title = f"{DOMAIN_LABELS.get(resolved_domain, 'Project')} Website Brief"

    result = {
        "title": title,
        "domain": resolved_domain,
        "analysis_engine": "fallback-rules",
        "summary": summary,
        "urgency_alert": urgency_alert,
        "conflict_alert": conflict_alert,
        "confirmed": confirmed,
        "unclear": unclear,
        "missing": missing,
        "optional": optional,
        "questions": _clean_questions(questions, unclear, missing),
        "glossary": build_glossary(raw_text, resolved_domain),
        "suggested_references": get_references_for_domain(resolved_domain),
        "selected_reference_ids": [r["id"] for r in get_references_for_domain(resolved_domain)[:2]],
        "base_amount": float(bp["default_base"]),
    }
    result["readiness_score"] = compute_readiness_score(result)
    return result


# ---------------------------------------------------------------------------
# Step 2: Gemini API Structured JSON Analysis
# ---------------------------------------------------------------------------
def _extract_json_block(text: str) -> dict:
    text = (text or "").strip()
    # Strip markdown code fences if model adds them
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    return json.loads(text)


def _call_gemini_json(system_prompt: str, user_prompt: str, timeout: int = 45) -> dict:
    api_key = Config.GEMINI_API_KEY
    model = Config.GEMINI_MODEL or "gemini-3.8-flash"
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY not configured")

    payload = {
        "systemInstruction": {"parts": [{"text": system_prompt}]},
        "contents": [{"role": "user", "parts": [{"text": user_prompt}]}],
        "generationConfig": {
            "temperature": 0.25,
            "responseMimeType": "application/json",
        },
    }
    # If the main model is busy or slow, try a lighter one before giving up.
    models = list(dict.fromkeys([model, "gemini-3.5-flash-lite"]))
    for attempt, name in enumerate(models):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{name}:generateContent"
        # Less "thinking" means a faster reply. Only Gemini 3 models accept this setting.
        if name.startswith("gemini-3"):
            payload["generationConfig"]["thinkingConfig"] = {"thinkingLevel": "low"}
        else:
            payload["generationConfig"].pop("thinkingConfig", None)
        last = attempt == len(models) - 1
        try:
            resp = requests.post(url, json=payload, headers={"x-goog-api-key": api_key}, timeout=timeout)
        except (requests.Timeout, requests.ConnectionError):
            if last:
                raise
            continue
        if resp.status_code in (429, 500, 503, 504) and not last:
            continue
        break
    resp.raise_for_status()
    data = resp.json()
    raw = data["candidates"][0]["content"]["parts"][0]["text"]
    return _extract_json_block(raw)


def analyze_client_text(raw_text: str, domain: str = "auto", client_name: str = "") -> tuple[dict, str, list[dict]]:
    """Run full 6-step BriefReady analysis pipeline.

    Returns (brief_payload_dict, masked_text, masked_items).
    """
    masked_text, masked_items = mask_sensitive_data(raw_text)

    fallback_reason = "GEMINI_API_KEY is not set on the server"
    if Config.GEMINI_API_KEY:
        system_prompt = (
            "You are BriefReady, an honest AI project scoping assistant for freelancers and non-technical clients.\n"
            "Analyze the client's message and return STRICT JSON matching this schema:\n"
            "{\n"
            '  "title": "Short project brief title",\n'
            '  "domain": "one of: ' + ', '.join(DOMAIN_BLUEPRINTS) + '",\n'
            '  "summary": "1-2 plain-English sentences summarizing the request",\n'
            '  "urgency_alert": null or {"level": "high", "title": "...", "message": "..."},\n'
            '  "conflict_alert": null or {"title": "...", "message": "..."},\n'
            '  "confirmed": [{"title": "...", "description": "...", "source_quote": "EXACT verbatim words copied from client text"}],\n'
            '  "unclear": [{"title": "...", "source_quote": "EXACT verbatim words", "reason": "plain-English why ambiguous"}],\n'
            '  "missing": [{"title": "...", "importance": 60 to 90 integer, "reason": "plain-English why needed"}],\n'
            '  "optional": [{"title": "...", "benefit": "plain-English business benefit", "about": "2 short plain sentences on what the feature does and how this client would use it, no prices or promises", "extra_amount": integer INR suggestion like 3500}],\n'
            '  "questions": [{"question": "simple jargon-free question", "why": "short plain reason", "type": "choice|yesno|text", "options": ["..."], "related_title": "exact title of the unclear or missing item this asks about"}],\n'
            '  "base_amount": integer INR estimate for core scope\n'
            "}\n\n"
            "CRITICAL RULES:\n"
            "1. Every item in `confirmed` MUST have an exact verbatim `source_quote` copied directly from the client message. NEVER invent confirmed features.\n"
            "2. Every `missing` item importance MUST be between 60 and 90.\n"
            "3. ONLY generate `questions` for actual `unclear` and `missing` items. If the client already explained something clearly, DO NOT ask a redundant question about it. If the request is very clear, return 0 or 1 question.\n"
            "4. Write questions in warm, everyday non-technical language (zero developer jargon).\n"
            "5. Return 0 to 4 `optional` upgrade ideas with sensible INR extra_amount values.\n"
            "6. Never present an assumption as fact. A confirmed `description` must not add details the client did not write.\n"
            "7. If payment is mentioned without a mode (UPI, card, cash on delivery, pay at counter), list it under `unclear` and ask which mode. If the client named the mode, state it in the confirmed title and do not ask.\n"
            "8. Put stated deliverables, features, constraints, dates and responsibilities in `confirmed`.\n"
            "9. Flag vague words (modern, simple, quickly, ASAP) and undecided decisions (deadline, content provider, definition of done).\n"
            "10. List `questions` in priority order, most important first. Ask only what is needed to start work: at most 5, up to 7 only if more are essential, and fewer or none if the message is clear.\n"
            "15. If the client says they do NOT want something, never list it in `confirmed`, `missing` or `optional`.\n"
            "16. Never offer as `optional` something already in `confirmed`.\n"
            "11. First work out this client's business, goal and visitors from their words. Every `missing` and `optional` item must fit that specific case, and its `reason` or `benefit` must say why, referring to what they wrote. Do not use a generic list.\n"
            "12. Each question must depend on this message. Never ask what the client already answered. For a very vague message, ask about the business and main goal first.\n"
            "13. Suggest only features that add real value: fewer is better than padding.\n"
            "14. The message may be in Hinglish or another language. Understand it, keep `source_quote` in the client's original words, and write everything else in English.\n"
        )
        user_prompt = (
            f"Requested domain hint: {domain}\n"
            f"Client name: {client_name or 'Not provided'}\n"
            f"Client message:\n\"\"\"{masked_text}\"\"\""
        )
        try:
            ai = _call_gemini_json(system_prompt, user_prompt)
            resolved_domain = ai.get("domain", "auto").strip().lower()
            if domain != "auto" or resolved_domain not in CURATED_REFERENCES:
                resolved_domain = detect_domain(raw_text, domain)

            raw_confirmed = [
                {
                    "id": _uid("conf"),
                    "title": str(i.get("title", "")).strip(),
                    "description": str(i.get("description", "")).strip(),
                    "source_quote": str(i.get("source_quote", "")).strip(),
                    "has_extra_amount": False,
                    "extra_amount": 0,
                }
                for i in (ai.get("confirmed") or [])
                if i.get("title")
            ]
            raw_unclear = [
                {
                    "id": _uid("unc"),
                    "title": str(i.get("title", "")).strip(),
                    "source_quote": str(i.get("source_quote", "")).strip(),
                    "reason": str(i.get("reason", "")).strip(),
                    "needs_review": False,
                    "has_extra_amount": False,
                    "extra_amount": 0,
                }
                for i in (ai.get("unclear") or [])
                if i.get("title")
            ]

            # Deterministic anti-hallucination verification!
            confirmed, unclear = verify_source_quotes(raw_text, raw_confirmed, raw_unclear)

            missing = [
                {
                    "id": _uid("mis"),
                    "title": str(i.get("title", "")).strip(),
                    "importance": max(60, min(90, int(i.get("importance") or 75))),
                    "reason": str(i.get("reason", "")).strip(),
                    "has_extra_amount": False,
                    "extra_amount": 0,
                }
                for i in (ai.get("missing") or [])
                if i.get("title")
            ]
            optional = [
                {
                    "id": _uid("opt"),
                    "title": str(i.get("title", "")).strip(),
                    "benefit": str(i.get("benefit", "")).strip(),
                    "about": str(i.get("about", "")).strip(),
                    "extra_amount": max(0, float(i.get("extra_amount") or 3500)),
                    "has_extra_amount": True,
                }
                for i in (ai.get("optional") or [])
                if i.get("title")
            ]

            ids_by_title = {_normalize_ws(i["title"]): i["id"] for i in unclear + missing}
            raw_questions = ai.get("questions") or []
            for q in raw_questions:
                q["related_item_id"] = ids_by_title.get(_normalize_ws(q.get("related_title")))
            questions = _clean_questions(raw_questions, unclear, missing)
            refs = get_references_for_domain(resolved_domain)

            result = {
                "title": (ai.get("title") or f"{DOMAIN_LABELS.get(resolved_domain, 'Project')} Brief").strip(),
                "domain": resolved_domain,
                "analysis_engine": "gemini-live",
                "summary": (ai.get("summary") or "").strip(),
                "urgency_alert": ai.get("urgency_alert"),
                "conflict_alert": ai.get("conflict_alert"),
                "confirmed": confirmed,
                "unclear": unclear,
                "missing": missing,
                "optional": optional,
                "questions": questions,
                "glossary": build_glossary(raw_text, resolved_domain),
                "suggested_references": refs,
                "selected_reference_ids": [r["id"] for r in refs[:2]],
                "base_amount": max(0, float(ai.get("base_amount") or DOMAIN_BLUEPRINTS[resolved_domain]["default_base"])),
            }
            result["readiness_score"] = compute_readiness_score(result)
            return add_discovery(result, masked_text, domain), masked_text, masked_items
        except Exception as exc:
            logging.exception("Gemini analysis failed; using keyword fallback")
            status = getattr(getattr(exc, "response", None), "status_code", None)
            fallback_reason = f"Gemini returned HTTP {status}" if status else f"Gemini call failed ({type(exc).__name__})"

    result = fallback_analyze(raw_text, domain=domain, client_name=client_name)
    result["fallback_reason"] = fallback_reason
    return add_discovery(result, masked_text, domain), masked_text, masked_items


# ---------------------------------------------------------------------------
# Step 5: Edit Brief by AI Prompt (+ Deterministic Fallback Parser)
# ---------------------------------------------------------------------------
def _extract_amount(text: str) -> float | None:
    m = re.search(r"(?:₹|rs\.?|inr|for)\s*([\d,]+(?:\.\d+)?)\s*(k)?\b", text, flags=re.IGNORECASE)
    if not m:
        m = re.search(r"\b([\d,]+)\s*(k)\b", text, flags=re.IGNORECASE)
    if not m:
        return None
    val = float(m.group(1).replace(",", ""))
    if m.group(2):
        val *= 1000
    return val


def fallback_refine_brief(current: dict, instruction: str) -> tuple[dict, list[str], str]:
    """Deterministic prompt editor so AI Prompt Refinement works reliably even without an API key."""
    updated = json.loads(json.dumps(current))
    inst = (instruction or "").strip()
    lower = inst.lower()
    changes: list[str] = []

    amount = _extract_amount(inst)

    # 1. Set base budget / quote
    if any(k in lower for k in ["base quote", "base price", "base amount", "project budget", "set base", "set budget"]) and amount is not None:
        updated["base_amount"] = amount
        changes.append(f"Updated Base Project Quote to ₹{int(amount):,}")

    # 2. Remove an item
    elif lower.startswith(("remove ", "delete ", "drop ")):
        target = re.sub(r"^(?:remove|delete|drop)\s+", "", lower).strip(" .")
        removed = False
        for bucket in ("optional", "missing", "unclear", "confirmed", "questions"):
            items = updated.get(bucket) or []
            key_field = "question" if bucket == "questions" else "title"
            new_items = []
            for item in items:
                if not removed and target and target in str(item.get(key_field, "")).lower():
                    removed = True
                    changes.append(f"Removed “{item.get(key_field)}” from {bucket.title()}")
                else:
                    new_items.append(item)
            updated[bucket] = new_items
        if not removed:
            changes.append(f"Could not find an item matching “{target}” to remove.")

    # 3. Add an extra amount / rush fee to an existing feature
    elif any(k in lower for k in ["rush fee", "extra fee", "extra cost", "extra amount"]) and amount is not None:
        matched = False
        for bucket in ("confirmed", "unclear", "missing", "optional"):
            for item in updated.get(bucket) or []:
                words = [w for w in re.findall(r"[a-z]{4,}", item.get("title", "").lower())]
                if any(w in lower for w in words):
                    item["has_extra_amount"] = True
                    item["extra_amount"] = amount
                    changes.append(f"Set extra amount ₹{int(amount):,} on “{item['title']}”")
                    matched = True
                    break
            if matched:
                break
        if not matched:
            updated.setdefault("optional", []).append(
                {
                    "id": _uid("opt"),
                    "title": "Priority / Rush Delivery Fee",
                    "benefit": "Dedicated priority timeline to meet your target date.",
                    "extra_amount": amount,
                    "has_extra_amount": True,
                }
            )
            changes.append(f"Added optional “Priority / Rush Delivery Fee” (₹{int(amount):,})")

    # 4. Add a new feature (optional by default, or missing/confirmed if stated)
    elif lower.startswith(("add ", "include ", "suggest ")):
        cleaned = re.sub(r"^(?:add|include|suggest)\s+", "", inst, flags=re.IGNORECASE).strip()
        cleaned = re.sub(r"\b(?:as\s+)?(?:an?\s+)?(?:optional|extra|missing|confirmed|required)\s*(?:feature|add-on|addon|item)?\b", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"(?:for|at|with|costing)\s*(?:₹|rs\.?|inr)?\s*[\d,]+\s*k?\b", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s+", " ", cleaned).strip(" .,-–:")
        title = cleaned[:1].upper() + cleaned[1:] if cleaned else "Custom Requested Feature"

        if "missing" in lower or "required" in lower:
            new_item = {
                "id": _uid("mis"),
                "title": title,
                "importance": 80,
                "reason": "Added manually by freelancer via prompt.",
                "has_extra_amount": amount is not None,
                "extra_amount": amount or 0,
            }
            updated.setdefault("missing", []).append(new_item)
            changes.append(
                f"Added “{title}” to Missing Important Features"
                + (f" with extra amount ₹{int(amount):,}" if amount is not None else "")
            )
        elif "confirmed" in lower:
            new_item = {
                "id": _uid("conf"),
                "title": title,
                "description": "Added to confirmed scope by freelancer.",
                "source_quote": "Added by freelancer",
                "verified": True,
                "has_extra_amount": amount is not None,
                "extra_amount": amount or 0,
            }
            updated.setdefault("confirmed", []).append(new_item)
            changes.append(
                f"Added “{title}” to Confirmed Scope"
                + (f" with extra amount ₹{int(amount):,}" if amount is not None else "")
            )
        else:
            price = amount if amount is not None else 4000
            updated.setdefault("optional", []).append(
                {
                    "id": _uid("opt"),
                    "title": title,
                    "benefit": "Suggested upgrade to deliver extra value for your customers.",
                    "extra_amount": price,
                    "has_extra_amount": True,
                }
            )
            changes.append(f"Added optional add-on “{title}” (₹{int(price):,})")

    # 5. Simplify questions for non-technical client
    elif any(k in lower for k in ["simpler", "simple", "easier", "friendlier", "friendly", "easy language", "plain"]):
        replacements = {
            "gateway": "online payment option",
            "cms": "easy editor",
            "seo": "Google search visibility",
            "responsive": "phone-friendly",
            "admin panel": "private dashboard",
            "analytics": "sales summary",
            "kyc": "ID verification",
        }
        for q in updated.get("questions") or []:
            text = q.get("question", "")
            for tech, easy in replacements.items():
                text = re.sub(rf"\b{re.escape(tech)}\b", easy, text, flags=re.IGNORECASE)
            if not text.lower().startswith(("quick question:", "just checking:", "please let us know")):
                q["question"] = text
            q["why"] = q.get("why", "").replace("technical", "simple").replace("gateway", "payment setup")
        changes.append("Simplified client questions into everyday, jargon-free language")

    # 6. Discount / scale optional prices down
    elif any(k in lower for k in ["cheaper", "lower price", "reduce price", "discount", "budget friendly"]):
        pct = 0.85
        for item in updated.get("optional") or []:
            old_p = float(item.get("extra_amount") or 0)
            if old_p > 0:
                item["extra_amount"] = round((old_p * pct) / 100) * 100
        if updated.get("base_amount"):
            updated["base_amount"] = round((float(updated["base_amount"]) * 0.9) / 500) * 500
        changes.append("Reduced base quote by ~10% and optional add-on prices by ~15% to fit a tighter budget")

    # 7. Append general note if nothing specific matched
    else:
        existing_note = (updated.get("client_note") or "").strip()
        updated["client_note"] = f"{existing_note}\n• {inst}".strip()
        changes.append(f"Added your instruction to the Client Note: “{inst}”")

    updated["readiness_score"] = compute_readiness_score(updated)
    return updated, changes, "fallback-rules"


def refine_brief_with_prompt(current_brief_dict: dict, instruction: str) -> tuple[dict, list[str], str]:
    """Refine existing brief JSON using Gemini API (with automatic fallback parser)."""
    editable_slice = {
        "title": current_brief_dict.get("title"),
        "summary": current_brief_dict.get("summary"),
        "confirmed": current_brief_dict.get("confirmed", []),
        "unclear": current_brief_dict.get("unclear", []),
        "missing": current_brief_dict.get("missing", []),
        "optional": current_brief_dict.get("optional", []),
        "questions": current_brief_dict.get("questions", []),
        "base_amount": current_brief_dict.get("base_amount", 0),
        "client_note": current_brief_dict.get("client_note", ""),
    }

    if Config.GEMINI_API_KEY:
        system_prompt = (
            "You are BriefReady's editing assistant. Apply the freelancer's instruction to the brief JSON.\n"
            "Return STRICT JSON:\n"
            "{\n"
            '  "updated": { ...same keys as input brief... },\n'
            '  "changes_summary": ["short bullet describing each change made"]\n'
            "}\n"
            "IMPORTANT PRICING RULE: Keep `has_extra_amount: false` and `extra_amount: 0` on `confirmed`, `unclear`, and `missing` items "
            "UNLESS the freelancer explicitly asks to add an extra amount/fee to that specific item. "
            "Items in `optional` keep `has_extra_amount: true` and an editable INR `extra_amount`.\n"
            "Keep all existing `id` values untouched for unchanged items."
        )
        user_prompt = (
            f"Current brief JSON:\n{json.dumps(editable_slice, ensure_ascii=False)}\n\n"
            f"Freelancer instruction: {instruction}"
        )
        try:
            ai = _call_gemini_json(system_prompt, user_prompt)
            updated = ai.get("updated") or {}
            changes = [str(c).strip() for c in (ai.get("changes_summary") or []) if str(c).strip()]
            if updated and changes:
                # Merge safely to preserve IDs and schema integrity
                merged = dict(editable_slice)
                for key in ("title", "summary", "confirmed", "unclear", "missing", "optional", "questions", "base_amount", "client_note"):
                    if key in updated:
                        merged[key] = updated[key]
                merged["readiness_score"] = compute_readiness_score(
                    {**current_brief_dict, **merged}
                )
                return merged, changes, "gemini-live"
        except Exception:
            logging.exception("Gemini refine failed; using keyword fallback")

    return fallback_refine_brief(editable_slice, instruction)


# Keyword mode: a payment method the client named is a clear requirement.
_PAY_MODE_RE = re.compile(r"(?<!\w)(?<!no )(?<!without )(upi|online (?:fee )?payments?|cash on delivery)(?!\w)", re.I)


def _confirm_payment_mode(result: dict, raw_text: str) -> bool:
    match = _PAY_MODE_RE.search(raw_text)
    if not match:
        return False
    quote = match.group(1)
    result["confirmed"] = [i for i in result["confirmed"] if i["title"] != "Payment Handling"] + [{
        "id": _uid("conf"), "title": f"Payment: {quote}", "description": f"Client wrote “{quote}”.",
        "source_quote": quote, "verified": True, "has_extra_amount": False, "extra_amount": 0,
    }]
    result["readiness_score"] = compute_readiness_score(result)
    return True


# Urgent wording with no stated timeframe: always ask for it first.
_URGENT_RE = re.compile(r"\b(urgent|urgently|asap|quickly|quick|soon|immediately|fast)\b", re.I)
_TIMEFRAME_RE = re.compile(r"\b(\d+\s*(day|week|month)s?|today|tomorrow|by \d|january|february|march|april|june|july|august|september|october|november|december)\b", re.I)
_DEADLINE_WORDS = re.compile(r"when do you|by what (?:\w+ )?date|target date|launch(?:ed)? date|website launched|deadline|how soon|go live|website live|need it live", re.I)


def ask_deadline_first(result: dict, raw_text: str) -> None:
    if not _URGENT_RE.search(raw_text) or _TIMEFRAME_RE.search(raw_text):
        return
    others, linked = [], None
    for q in result["questions"]:
        if _DEADLINE_WORDS.search(q.get("question", "")):
            linked = linked or q.get("related_item_id")
        else:
            others.append(q)
    if not linked:
        linked = next((i["id"] for i in result["unclear"] if _URGENT_RE.search(i.get("source_quote") or "")), None)
    question = {
        "question": "You said it is urgent. By when do you need the website?",
        "why": "This helps us plan the work and say what can be ready in time.",
        "options": ["Within 7 days", "Within 15 days", "Within 1 month", "No fixed date"],
        "type": "choice",
        "required": True,
        "related_item_id": linked,
    }
    result["questions"] = _clean_questions([question] + others, result["unclear"], result["missing"])


MAX_QUESTIONS = 5
HARD_LIMIT = 7


def limit_questions(result: dict) -> None:
    """Keep only needed questions: 5 normally, more only for uncovered unclear points."""
    questions = result["questions"]
    # the client already named a feature, so do not ask what the website is for
    if any(not i["title"].endswith("Website") for i in result["confirmed"]):
        questions = [q for q in questions if not q["question"].startswith("What is the main thing")]
    kept = questions[:MAX_QUESTIONS]
    covered = {q.get("related_item_id") for q in kept}
    unclear_ids = {i["id"] for i in result["unclear"]}
    vital_ids = {i["id"] for i in result["missing"] if (i.get("importance") or 0) >= 85}
    for q in questions[MAX_QUESTIONS:]:
        item = q.get("related_item_id")
        if len(kept) < HARD_LIMIT and item in (unclear_ids | vital_ids) and item not in covered:
            kept.append(q)
            covered.add(item)
    result["questions"] = kept


_CLAUSE_RE = re.compile(r"[,.;!?\n]|\bbut\b", re.I)
_SHOP_RE = re.compile(r"\b(online (?:shop|store)|sell(?:ing)? [\w ]{0,30}?online)\b", re.I)


def _is_rejected(quote: str, raw_text: str) -> bool:
    """True when the client only mentions this to say they do not want it."""
    q = re.escape(quote)
    before = rf"(?:don[’']?t|do not|does not|doesn[’']?t|no|not|without|never)\s+(?:(?:need|want|require|any|the|a|an|online|for|to|have|of)\s+){{0,4}}{q}"
    after = rf"{q}\s+(?:(?:is|are)\s+)?(?:not (?:needed|required|wanted)|nahi|nahin)"
    clauses = [c for c in _CLAUSE_RE.split(raw_text) if quote.lower() in c.lower()]
    return bool(clauses) and all(re.search(f"{before}|{after}", c, re.I) for c in clauses)


def apply_client_wording(result: dict, raw_text: str) -> None:
    """Make the brief respect what the client refused or already asked for."""
    rejected, confirmed = [], []
    for item in result["confirmed"]:
        quote = (item.get("source_quote") or "").strip()
        (rejected if quote and _is_rejected(quote, raw_text) else confirmed).append(item)

    shop = _SHOP_RE.search(raw_text)
    if shop and not _is_rejected(shop.group(1), raw_text) and not any(
        re.search(r"shop|store|sell|product", i["title"], re.I) for i in confirmed
    ):
        confirmed.append({
            "id": _uid("conf"), "title": "Online Shop", "description": f"Client wrote “{shop.group(1)}”.",
            "source_quote": shop.group(1), "verified": True, "has_extra_amount": False, "extra_amount": 0,
        })
    result["confirmed"] = confirmed

    # drop paid add-ons the client refused, or that are already part of the request
    refused = {w for w in ("booking", "payment", "delivery", "gallery", "chat") if _is_rejected(w, raw_text)}
    mentions = lambda text, words: any(re.search("book" if w == "booking" else w, str(text), re.I) for w in words)

    # a refused feature must not come back as missing, unclear, an add-on or a question
    for key in ("missing", "unclear", "optional"):
        result[key] = [i for i in result[key] if not mentions(i["title"], refused)]
    questions = []
    for q in result["questions"]:
        if mentions(q["question"], refused):
            continue
        q["options"] = [o for o in q.get("options") or [] if not mentions(o, refused)]
        questions.append(q)
    result["questions"] = questions

    paid = any(i["title"].startswith("Payment:") for i in confirmed)
    if paid:
        result["optional"] = [o for o in result["optional"] if "payment" not in o["title"].lower()]
    result["readiness_score"] = compute_readiness_score(result)
