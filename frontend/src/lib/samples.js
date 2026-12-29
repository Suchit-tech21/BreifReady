export const DOMAIN_OPTIONS = [
  { id: "auto", label: "Auto-detect domain" },
  { id: "restaurant", label: "Restaurant & Cafe" },
  { id: "ecommerce", label: "E-commerce & Store" },
  { id: "clinic", label: "Clinic & Wellness" },
  { id: "portfolio", label: "Portfolio & Agency" },
  { id: "edtech", label: "EdTech & Coaching" },
  { id: "saas", label: "SaaS & Web App" },
  { id: "realestate", label: "Real Estate & Property" },
  { id: "travel", label: "Hotel, Travel & Tourism" },
  { id: "fitness", label: "Gym, Fitness & Yoga" },
  { id: "salon", label: "Salon & Beauty" },
  { id: "events", label: "Events & Wedding" },
  { id: "ngo", label: "NGO & Community" },
  { id: "services", label: "Professional Services (CA, Legal, Consulting)" },
  { id: "automobile", label: "Automobile & Garage" },
  { id: "construction", label: "Construction & Interior Design" },
  { id: "manufacturing", label: "Manufacturing & B2B" },
  { id: "media", label: "Blog, News & Creator" },
  { id: "general", label: "Other / General Business" },
];

export const SAMPLE_REQUESTS = [
  {
    id: "vague_restaurant",
    label: "Vague Restaurant",
    badge: "Shows gaps & urgency",
    clientName: "Spice & Basil",
    domain: "restaurant",
    text: "Hi, I need a modern website for Spice & Basil restaurant to manage payment, dishes and orders. Need it urgently! Please call me at 9876543210 or email owner@spicebasil.in.",
  },
  {
    id: "detailed_clinic",
    label: "Clear Detailed Clinic",
    badge: "Skips redundant Qs",
    clientName: "SmileCare Dental",
    domain: "clinic",
    text: "Hello, we need a mobile-friendly website for SmileCare Dental Clinic with doctor profiles, services and treatments list, online appointment booking slots, clinic address and timings, patient FAQs, and WhatsApp reminders. Patients only enter their name and phone number, we already have all doctor photos ready, patients will call the clinic to reschedule, and no online payment is needed on the website. Target launch date: 25 January 2027.",
  },
  {
    id: "ecommerce_store",
    label: "Handmade Store",
    badge: "E-commerce",
    clientName: "KalaCraft Studio",
    domain: "ecommerce",
    text: "We want an online store to sell handmade jewellery with products catalog, shopping cart, search filters, and simple payment checkout. Should look professional and launch quickly.",
  },
];

export const REFINE_SUGGESTIONS = [
  "Add WhatsApp ordering as optional for ₹3,500",
  "Make the client questions simpler and friendlier",
  "Set base quote to ₹32,000",
  "Add ₹2,000 rush fee to payment handling",
  "Remove table QR code ordering",
];
