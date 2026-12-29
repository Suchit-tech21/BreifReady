import { jsPDF } from "jspdf";

// The built-in PDF fonts have no rupee sign
const money = (n) => `Rs. ${Math.round(n).toLocaleString("en-IN")}`;

export const pricedFeatures = (brief) =>
  (brief.optional || []).filter((i) => i.has_extra_amount !== false && Number(i.extra_amount) > 0);

// picked: the freelancer's ticks; without one, the client's own choice counts
export const isBilled = (brief, item, picked = {}) =>
  picked[item.id] ?? brief.client_response?.optional_choices?.[item.id] === "yes";

export function invoiceLines(brief, picked) {
  const extras = [...(brief.confirmed || []), ...(brief.unclear || []), ...(brief.missing || [])]
    .filter((i) => i.has_extra_amount);
  return [
    ["Core project scope", brief.base_amount],
    ...extras.map((i) => [i.title, i.extra_amount]),
    ...pricedFeatures(brief)
      .filter((i) => isBilled(brief, i, picked))
      .map((i) => [i.title, i.extra_amount, true]),
    ...(brief.change_requests || [])
      .filter((c) => c.status === "Approved")
      .map((c) => [`Change: ${c.title || c.description || c.request_text || "approved request"}`, c.extra_amount]),
  ]
    .map(([name, amount, advanced]) => [String(name || "Item"), Number(amount || 0), advanced])
    .filter(([, amount]) => amount > 0);
}

// stage: index of a payment stage, or null for the whole project
export function buildInvoice({ brief, quote, stage, from, upiId, picked }) {
  const doc = new jsPDF();
  let y = 20;
  const write = (text, { size = 10, bold = false, amount } = {}) => {
    doc.setFont("helvetica", bold ? "bold" : "normal").setFontSize(size);
    const rows = doc.splitTextToSize(String(text), 130);
    if (y + rows.length * size * 0.5 > 280) {
      doc.addPage();
      y = 20;
    }
    doc.text(rows, 15, y);
    if (amount !== undefined) doc.text(amount, 195, y, { align: "right" });
    y += rows.length * size * 0.5 + 2;
  };

  const lines = invoiceLines(brief, picked);
  const rush = quote?.rush || 0;
  const total = lines.reduce((t, [, a]) => t + a, 0) + rush;
  const paid = (quote?.stages || []).reduce((t, s, i) => t + (quote.payments?.[i]?.received ? s.amount : 0), 0);
  const current = stage === null ? null : quote.stages[stage];
  const received = current && quote.payments?.[stage]?.received;
  const due = current ? (received ? 0 : current.amount) : Math.max(0, total - paid);

  write("INVOICE", { size: 20, bold: true });
  write(`No: INV-${brief.id}-${current ? stage + 1 : "FULL"}    Date: ${new Date().toLocaleDateString("en-IN")}`);
  y += 4;
  write("From", { bold: true });
  write(from);
  y += 2;
  write("Bill to", { bold: true });
  write(brief.client_name || "Client");
  write(`Project: ${brief.title}`);
  y += 4;
  const section = (title, rows) => {
    if (!rows.length) return;
    write(title, { bold: true });
    rows.forEach(([name, a]) => write(name, { amount: money(a) }));
    y += 2;
  };
  section("Project work", lines.filter((l) => !l[2]));
  section("Additional / advanced features", lines.filter((l) => l[2]));
  if (rush) write(`Rush charge (${quote.rush_percent}%)`, { amount: money(rush) });
  write("Project total", { bold: true, amount: money(total) });
  y += 4;
  if (current) write(`This invoice: ${current.name} (${current.percent}%)`, { amount: money(current.amount) });
  else if (paid) write("Already received", { amount: money(paid) });
  write(due ? "AMOUNT DUE" : "PAID - nothing due", { size: 13, bold: true, amount: money(due) });
  if (due && upiId) write(`Pay by UPI to: ${upiId}`);
  return doc;
}
