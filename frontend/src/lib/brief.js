// Deliverables come only from what the client wrote or explicitly chose to include.
export function getDeliverables(brief) {
  const choices = brief.client_response?.missing_choices || {};
  return [
    ...(brief.confirmed || []),
    ...(brief.missing || []).filter((m) => choices[m.id] === "include"),
  ];
}

export function briefToText(brief) {
  const list = (title, items, line) =>
    items?.length ? `\n${title}\n${items.map(line).join("\n")}\n` : "";
  const quote = (i) => (i.source_quote ? ` (client wrote: “${i.source_quote}”)` : "");

  return [
    `${brief.title}\n`,
    list("CONFIRMED", brief.confirmed, (i) => `- ${i.title}${quote(i)}`),
    list("UNCLEAR", brief.unclear, (i) => `- ${i.title}${quote(i)}`),
    list("MISSING DECISIONS", brief.missing, (i) => `- ${i.title}`),
    list("DELIVERABLES CHECKLIST", getDeliverables(brief), (i) => `[ ] ${i.title}${i.description ? ": " + i.description : ""}`),
    list("OPTIONAL (not included unless agreed)", brief.optional, (i) => `- ${i.title}: ₹${i.extra_amount || 0}`),
    list("QUESTIONS FOR YOU", brief.questions, (q, n) => `${n + 1}. ${q.question}${q.options?.length ? " [" + q.options.join(" / ") + "]" : ""}`),
  ].join("");
}
