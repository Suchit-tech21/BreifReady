"""Curated, real reference websites (5-6 per domain) and plain-language glossary.

Using curated real URLs prevents AI hallucinated/404 links during client reviews and demos.
"""

DOMAIN_LABELS = {
    "general": "General Business",
    "restaurant": "Restaurant & Cafe",
    "ecommerce": "E-commerce & Store",
    "clinic": "Clinic & Wellness",
    "portfolio": "Portfolio & Agency",
    "edtech": "EdTech & Coaching",
    "saas": "SaaS & Web App",
}

CURATED_REFERENCES = {
    "restaurant": [
        {
            "id": "ref_rest_1",
            "title": "Sweetgreen",
            "url": "https://www.sweetgreen.com",
            "tag": "Clean Ordering",
            "description": "Fast visual menu with ingredient details, nutrition info, and smooth online ordering.",
        },
        {
            "id": "ref_rest_2",
            "title": "Dishoom",
            "url": "https://www.dishoom.com",
            "tag": "Story & Ambience",
            "description": "Warm storytelling layout with clear menu browsing, gallery, and easy table booking.",
        },
        {
            "id": "ref_rest_3",
            "title": "Zomato Hyperpure",
            "url": "https://www.hyperpure.com",
            "tag": "Catalog & Scale",
            "description": "Structured category navigation suited for menus with lots of dishes and pricing tiers.",
        },
        {
            "id": "ref_rest_4",
            "title": "Starbucks India",
            "url": "https://www.starbucks.in",
            "tag": "Loyalty & App Flow",
            "description": "Simple mobile-first browsing with rewards, store locator, and order-ahead ideas.",
        },
        {
            "id": "ref_rest_5",
            "title": "Toast Restaurant Demo",
            "url": "https://pos.toasttab.com/products/online-ordering",
            "tag": "Order Management",
            "description": "Shows practical online order flow, pickup/delivery toggles, and payment checkout.",
        },
        {
            "id": "ref_rest_6",
            "title": "Blue Tokai Coffee",
            "url": "https://bluetokaicoffee.com",
            "tag": "Indian D2C Cafe",
            "description": "Modern Indian cafe site combining store locator, product catalog, and brand feel.",
        },
    ],
    "ecommerce": [
        {
            "id": "ref_ecom_1",
            "title": "Allbirds",
            "url": "https://www.allbirds.com",
            "tag": "Minimal Product Page",
            "description": "Crisp product photography, size guides, reviews, and friction-free checkout.",
        },
        {
            "id": "ref_ecom_2",
            "title": "boAt Lifestyle",
            "url": "https://www.boat-lifestyle.com",
            "tag": "Indian D2C Store",
            "description": "High-converting Indian storefront with deals, UPI checkout cues, and category tabs.",
        },
        {
            "id": "ref_ecom_3",
            "title": "Nykaa",
            "url": "https://www.nykaa.com",
            "tag": "Filters & Search",
            "description": "Strong search, brand/price filters, wishlist, and rating-driven browsing.",
        },
        {
            "id": "ref_ecom_4",
            "title": "Gymshark",
            "url": "https://www.gymshark.com",
            "tag": "Mobile Storefront",
            "description": "Quick variant selection, clean cart drawer, and clear shipping/return banners.",
        },
        {
            "id": "ref_ecom_5",
            "title": "Shopify Demo Store",
            "url": "https://www.shopify.com/examples",
            "tag": "Store Inspiration",
            "description": "Curated gallery of real online stores across fashion, food, and home goods.",
        },
        {
            "id": "ref_ecom_6",
            "title": "Chumbak",
            "url": "https://www.chumbak.com",
            "tag": "Gift & Lifestyle",
            "description": "Playful visual merchandising with gifting collections and festive banners.",
        },
    ],
    "clinic": [
        {
            "id": "ref_clinic_1",
            "title": "One Medical",
            "url": "https://www.onemedical.com",
            "tag": "Trust & Booking",
            "description": "Calm healthcare aesthetic with clear services, doctor info, and easy appointment booking.",
        },
        {
            "id": "ref_clinic_2",
            "title": "Practo",
            "url": "https://www.practo.com",
            "tag": "Doctor Discovery",
            "description": "Familiar Indian healthcare booking pattern with slots, fees, and verified reviews.",
        },
        {
            "id": "ref_clinic_3",
            "title": "Tend Dental",
            "url": "https://www.hellotend.com",
            "tag": "Modern Studio",
            "description": "Friendly modern clinic website that lowers patient anxiety with clear pricing & FAQs.",
        },
        {
            "id": "ref_clinic_4",
            "title": "Parsley Health",
            "url": "https://www.parsleyhealth.com",
            "tag": "Wellness Plans",
            "description": "Explains treatment steps clearly in plain language with strong patient testimonials.",
        },
        {
            "id": "ref_clinic_5",
            "title": "Apollo 24|7",
            "url": "https://www.apollo247.com",
            "tag": "Multi-Service Clinic",
            "description": "Shows how to organize appointments, lab tests, and tele-consultation clearly.",
        },
        {
            "id": "ref_clinic_6",
            "title": "Zocdoc",
            "url": "https://www.zocdoc.com",
            "tag": "Slot Picker UX",
            "description": "Clean appointment-first entry point so visitors book in under 30 seconds.",
        },
    ],
    "portfolio": [
        {
            "id": "ref_port_1",
            "title": "Webflow Showcase",
            "url": "https://webflow.com/made-in-webflow",
            "tag": "Creative Layouts",
            "description": "Browse polished modern portfolio and agency sites for visual style direction.",
        },
        {
            "id": "ref_port_2",
            "title": "Stripe Design",
            "url": "https://stripe.com",
            "tag": "Clean Precision",
            "description": "Benchmark for crisp typography, clear spacing, and trustworthy product presentation.",
        },
        {
            "id": "ref_port_3",
            "title": "Pentagram",
            "url": "https://www.pentagram.com",
            "tag": "Editorial Grid",
            "description": "Image-first case-study grid that puts client projects front and center.",
        },
        {
            "id": "ref_port_4",
            "title": "Instrument",
            "url": "https://www.instrument.com",
            "tag": "Agency Case Studies",
            "description": "Shows how to explain outcomes, process, and contact calls-to-action cleanly.",
        },
        {
            "id": "ref_port_5",
            "title": "Awwwards Nominees",
            "url": "https://www.awwwards.com/websites/portfolio/",
            "tag": "Visual Reference",
            "description": "Diverse award-winning portfolio designs to pick your preferred mood and pace.",
        },
        {
            "id": "ref_port_6",
            "title": "Read.cv",
            "url": "https://read.cv",
            "tag": "Minimal Bio",
            "description": "Ultra-simple, fast-loading layout for freelancers who want zero clutter.",
        },
    ],
    "edtech": [
        {
            "id": "ref_edu_1",
            "title": "Duolingo",
            "url": "https://www.duolingo.com",
            "tag": "Friendly Onboarding",
            "description": "Clear value proposition in one line with playful, motivating sign-up flow.",
        },
        {
            "id": "ref_edu_2",
            "title": "Coursera",
            "url": "https://www.coursera.org",
            "tag": "Course Catalog",
            "description": "Structured syllabus previews, instructor credibility, and certificate highlights.",
        },
        {
            "id": "ref_edu_3",
            "title": "Khan Academy",
            "url": "https://www.khanacademy.org",
            "tag": "Student Clarity",
            "description": "Easy-to-navigate subjects and progress tracking for students and parents.",
        },
        {
            "id": "ref_edu_4",
            "title": "Maven",
            "url": "https://maven.com",
            "tag": "Cohort Workshops",
            "description": "Great model for live coaching batches, schedules, outcomes, and testimonials.",
        },
        {
            "id": "ref_edu_5",
            "title": "Physics Wallah",
            "url": "https://www.pw.live",
            "tag": "Indian Coaching",
            "description": "Batch pricing cards, exam categories, and clear enrollment calls-to-action.",
        },
        {
            "id": "ref_edu_6",
            "title": "Brilliant",
            "url": "https://brilliant.org",
            "tag": "Interactive Learning",
            "description": "Clean visual explanations showing how courses engage learners day to day.",
        },
    ],
    "saas": [
        {
            "id": "ref_saas_1",
            "title": "Linear",
            "url": "https://linear.app",
            "tag": "Modern Productivity",
            "description": "Benchmark for crisp speed, focused workflows, and uncluttered software UI.",
        },
        {
            "id": "ref_saas_2",
            "title": "Notion",
            "url": "https://www.notion.so",
            "tag": "Clear Feature Tour",
            "description": "Explains flexible software with simple visuals, templates, and pricing tiers.",
        },
        {
            "id": "ref_saas_3",
            "title": "Cal.com",
            "url": "https://cal.com",
            "tag": "Simple Booking SaaS",
            "description": "Clean landing page with clear free vs paid plans and quick demo flow.",
        },
        {
            "id": "ref_saas_4",
            "title": "Razorpay",
            "url": "https://razorpay.com",
            "tag": "Indian SaaS Clarity",
            "description": "Clear product modules, trust badges, and transparent fee communication.",
        },
        {
            "id": "ref_saas_5",
            "title": "Loom",
            "url": "https://www.loom.com",
            "tag": "Instant Value Demo",
            "description": "Shows the product in action immediately so non-technical buyers understand it fast.",
        },
        {
            "id": "ref_saas_6",
            "title": "Zoho",
            "url": "https://www.zoho.com",
            "tag": "Business Suite",
            "description": "Practical reference for SMB dashboards, role access, and invoicing tools.",
        },
    ],
}

COMMON_GLOSSARY = {
    "payment gateway": "A secure service (like Razorpay or UPI) that collects money online from customers and sends it to your bank account.",
    "responsive design": "Your website automatically adjusts nicely to look good on phones, tablets, and laptops.",
    "admin panel": "A private back-office page where only you can log in to update prices, photos, orders, or bookings.",
    "domain & hosting": "The domain is your website name (like xyz.com); hosting is the online space that keeps your website running 24/7.",
    "seo": "Setting up page titles and descriptions so Google shows your business when people search nearby.",
    "ssl certificate": "The little lock icon in the browser that keeps customer details and payments safe.",
    "qr ordering": "A printable table code customers scan with their phone camera to view your menu and order.",
    "cms": "An easy editor that lets you change text and photos yourself without calling a developer.",
    "whatsapp integration": "A button that sends order details, booking requests, or customer questions straight to your WhatsApp.",
    "gst invoice": "An automatic downloadable bill showing tax breakdown for customers and accounting.",
    "role-based access": "Different logins so staff, managers, and owners only see the buttons they need.",
    "analytics": "A simple summary showing how many visitors, orders, or bookings your website gets.",
}


def get_references_for_domain(domain: str) -> list[dict]:
    normalized = (domain or "restaurant").strip().lower()
    if normalized not in CURATED_REFERENCES:
        normalized = "saas"
    return [dict(item) for item in CURATED_REFERENCES[normalized]]


def build_glossary(text: str, domain: str = "restaurant") -> list[dict]:
    lowered = (text or "").lower()
    items = []
    seen = set()

    priority_terms = {
        "restaurant": ["payment gateway", "qr ordering", "admin panel", "whatsapp integration", "responsive design", "domain & hosting"],
        "ecommerce": ["payment gateway", "gst invoice", "admin panel", "responsive design", "seo", "ssl certificate"],
        "clinic": ["whatsapp integration", "admin panel", "responsive design", "seo", "ssl certificate", "role-based access"],
        "portfolio": ["responsive design", "cms", "domain & hosting", "seo", "analytics", "ssl certificate"],
        "edtech": ["payment gateway", "admin panel", "role-based access", "responsive design", "analytics", "ssl certificate"],
        "saas": ["role-based access", "payment gateway", "analytics", "ssl certificate", "admin panel", "responsive design"],
    }

    for term, explanation in COMMON_GLOSSARY.items():
        if term in lowered or (term.split()[0] in lowered and len(term.split()[0]) > 3):
            items.append({"term": term.title(), "explanation": explanation})
            seen.add(term)

    for term in priority_terms.get(domain, ["payment gateway", "responsive design", "admin panel"]):
        if term not in seen and len(items) < 5:
            items.append({"term": term.title(), "explanation": COMMON_GLOSSARY[term]})
            seen.add(term)

    return items[:6]


from domains import EXTRA, GENERAL_SITES, refs  # noqa: E402

for _key, _row in EXTRA.items():
    DOMAIN_LABELS[_key] = _row[0]
    CURATED_REFERENCES[_key] = refs(_key, _row[-1])
CURATED_REFERENCES["general"] = refs("general", GENERAL_SITES)
