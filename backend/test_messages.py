"""Run sample client messages through your own Gemini key. Usage: python test_messages.py"""
from ai_engine import analyze_client_text

MESSAGES = [
    "I need a restaurant website to manage payment, dishes and orders",
    "I need a urgent website for my restaurant",
    "website for my salon, booking also",
    "online shop for clothes",
    "Gym website with online fee payment by UPI",
    "I don't need online booking for my salon, just show prices",
    "Bhai, salon ka website chahiye, booking bhi ho",
]

with open("results.txt", "w", encoding="utf-8") as out:
    for message in MESSAGES:
        result, _, _ = analyze_client_text(message)
        lines = [
            f"\nMESSAGE: {message}",
            f"Engine: {result['analysis_engine']} {result.get('fallback_reason') or ''}",
            "Confirmed: " + "; ".join(i["title"] for i in result["confirmed"]),
            "Unclear: " + "; ".join(i["title"] for i in result["unclear"]),
            "Missing: " + "; ".join(i["title"] for i in result["missing"]),
            "Optional: " + "; ".join(i["title"] for i in result["optional"]),
            "Questions: " + " | ".join(q["question"] for q in result["questions"]),
        ]
        print("\n".join(lines))
        out.write("\n".join(lines) + "\n")
print("\nSaved to results.txt")
