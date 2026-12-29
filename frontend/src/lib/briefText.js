// Plain-text brief. Only confirmed items are stated as facts.
export function buildBriefText(brief) {
  const answers = brief.client_response?.answers || {};
  const open = [...(brief.unclear || []), ...(brief.missing || [])].filter((i) => !i.resolved);
  const confirmed = brief.confirmed || [];
  return [
    brief.title,
    "",
    "CONFIRMED DELIVERABLES CHECKLIST",
    ...(confirmed.length
      ? confirmed.map((i) => `[ ] ${i.title} (client wrote: "${i.source_quote || "added by freelancer"}")`)
      : ["Nothing confirmed yet."]),
    "",
    "TO BE CONFIRMED",
    ...(open.length
      ? open.map((i) => {
          const reply = (brief.questions || [])
            .filter((q) => q.related_item_id === i.id && answers[q.id])
            .map((q) => answers[q.id])
            .join(", ");
          return `- ${i.title}: ${reply ? `client replied "${reply}" (please review)` : "To be confirmed"}`;
        })
      : ["Nothing pending."]),
  ].join("\n");
}

export function buildQuestionsText(brief) {
  return (brief.questions || [])
    .map((q, n) => {
      const options = (q.options || []).map((o) => `   [ ] ${o}`);
      return [`${n + 1}. ${q.question}`, ...options].join("\n");
    })
    .join("\n\n");
}
