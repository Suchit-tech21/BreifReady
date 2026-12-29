"""Extra business types, plus discovery questions for very short client messages."""
import re

# id: (label, keywords, features "keyword:Title", key question, options, add-on, price, reference sites)
EXTRA = {
 "realestate": ("Real Estate & Property", "real estate,property,properties,flat,plot,broker,builder", "listing:Property Listings,search:Property Search,enquiry:Lead Enquiry Form", "What do you mainly offer?", "Sale,Rent,New projects,All", "Map-based Property Search", 8000, "housing.com,magicbricks.com,99acres.com,nobroker.in,zillow.com"),
 "travel": ("Hotel, Travel & Tourism", "hotel,resort,travel,tour,tourism,homestay,trip", "room:Room / Package Listings,booking:Booking Requests,gallery:Photo Gallery", "What do visitors book?", "Rooms,Tour packages,Transport,Mixed", "Online Advance Payment", 7000, "airbnb.com,booking.com,tajhotels.com,makemytrip.com,oyorooms.com"),
 "fitness": ("Gym, Fitness & Yoga", "gym,fitness,yoga,workout,trainer,zumba", "membership:Membership Plans,schedule:Class Schedule,trainer:Trainer Profiles", "How do members join?", "Visit the gym,Enquire online,Pay online", "Online Membership Payment", 6000, "cult.fit,anytimefitness.com,planetfitness.com,onepeloton.com,goldsgym.com"),
 "salon": ("Salon & Beauty", "salon,spa,beauty,parlour,makeup,haircut", "service:Service & Price List,booking:Appointment Booking,gallery:Work Gallery", "How should customers book?", "Online slot,WhatsApp,Phone call", "WhatsApp Booking Reminders", 4000, "urbancompany.com,lakmesalon.in,toniandguy.com,aveda.com,drybar.com"),
 "events": ("Events & Wedding", "event,events,wedding,decorator,catering,banquet", "package:Packages,gallery:Event Gallery,enquiry:Enquiry Form", "Which events do you handle?", "Weddings,Corporate,Parties,All", "Date Availability Calendar", 5000, "wedmegood.com,weddingwire.in,theknot.com,eventbrite.com,zola.com"),
 "ngo": ("NGO & Community", "ngo,trust,charity,donation,donate,volunteer,temple", "donation:Donations,volunteer:Volunteer Sign-up,event:Events & Updates", "What should visitors do?", "Donate,Volunteer,Learn about us", "Donation Receipts", 5000, "giveindia.org,akshayapatra.org,cry.org,goonj.org,charitywater.org"),
 "services": ("Professional Services (CA, Legal, Consulting)", "lawyer,advocate,chartered accountant,consultant,consultancy,legal,tax,insurance", "service:Services List,consultation:Consultation Booking,team:Team Profiles", "How should a new client start?", "Enquiry form,Book a call,WhatsApp", "Secure Document Upload", 8000, "cleartax.in,vakilsearch.com,mckinsey.com,deloitte.com,legalzoom.com"),
 "automobile": ("Automobile & Garage", "car,cars,bike,garage,vehicle,automobile,showroom", "vehicle:Vehicle Listings,service:Service Booking,enquiry:Enquiry Form", "What is your main business?", "Selling vehicles,Repair and service,Rental", "Service Due Reminders", 5000, "carwale.com,cardekho.com,cars24.com,spinny.com,gomechanic.in"),
 "construction": ("Construction & Interior Design", "construction,interior,contractor,renovation,furniture", "project:Project Gallery,quote:Quote Request,service:Services List", "What should the site bring you?", "Quote requests,Calls,Showing past work", "Cost Estimate Calculator", 9000, "livspace.com,homelane.com,designcafe.com,houzz.com,asianpaints.com"),
 "manufacturing": ("Manufacturing & B2B", "manufacturer,manufacturing,factory,supplier,wholesale,industrial", "product:Product Catalog,quote:Quote Request,certificate:Certifications", "How do buyers order?", "Ask for a quote,Order online,Call sales", "Downloadable PDF Catalog", 4500, "indiamart.com,tradeindia.com,tatasteel.com,siemens.com,bosch.com"),
 "media": ("Blog, News & Creator", "blog,news,magazine,articles,creator,youtube,podcast", "article:Articles,video:Videos,subscribe:Subscriptions", "What will you publish most?", "Articles,Videos,Podcasts,Mixed", "Newsletter Sign-up", 3500, "thebetterindia.com,medium.com,theverge.com,yourstory.com,substack.com"),
}
GENERAL_SITES = "apple.com,stripe.com,notion.com,airbnb.com,mailchimp.com"


def refs(domain, sites):
    return [{"id": f"ref_{domain}_{i}", "title": s.split(".")[0].title(), "url": f"https://www.{s}" if s.count(".") == 1 else f"https://{s}",
             "tag": "Style example", "description": "Ask the client what they like about this site's look and flow."}
            for i, s in enumerate(sites.split(","), 1)]


def is_thin(text):
    return len(re.findall(r"\w+", text or "")) <= 20


def discovery_questions(text, label, has_deadline):
    """label is None when the business type is still unknown."""
    q = lambda question, options="", why="Your message was short, so this helps us plan the right website.": {
        "question": question, "why": why, "options": [o for o in options.split("|") if o],
        "type": "choice" if options else "text", "required": True}
    out = []
    if not label:
        out.append(q("What does your business or organisation do? (one or two lines)"))
    out.append(q("What is the main thing the website should do for you?", "Show information|Get enquiries or calls|Take bookings|Sell online|Not sure, suggest"))
    if re.search(r"\b(advanced|modern|best|premium|professional)\b", text, re.I):
        out.append(q("When you say you want a high-quality or advanced website, what matters most?", "Beautiful design|Online payments or bookings|Login and dashboard|Speed and Google search|Not sure, suggest"))
    out.append(q("Who will mainly visit it?", "Local customers|Customers across India|Other businesses|Members or students"))
    out.append(q("Do you have a website or social page now? Paste the link, or write “none”."))
    out.append(q("Do you have your logo, photos and text ready?", "Yes, all|Some|None, need help"))
    if not has_deadline:
        out.append(q("By what date do you need it live?", "Within 1 week|2–3 weeks|About 1 month|Flexible"))
    out.append(q("What budget range are you comfortable with?", "Under ₹20,000|₹20,000–₹40,000|₹40,000–₹75,000|₹75,000+|Not sure"))
    return out
