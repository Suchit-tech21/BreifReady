import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

function pdfINR(amount) {
  return `INR ${Math.round(Number(amount || 0)).toLocaleString("en-IN")}`;
}

export function exportBriefToPDF(brief) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 40;

  // Brand Header Banner
  doc.setFillColor(16, 30, 49);
  doc.rect(0, 0, pageWidth, 88, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(20);
  doc.text("BriefReady", margin, 36);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(190, 212, 228);
  doc.text("Clear, Agreed Project Brief  •  Confirm before you build", margin, 54);

  // Readiness Pill inside header
  const scoreText = `Readiness: ${brief.readiness_score || 0}%`;
  doc.setFillColor(13, 122, 108);
  doc.roundedRect(pageWidth - margin - 110, 28, 110, 28, 14, 14, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.text(scoreText, pageWidth - margin - 55, 46, { align: "center" });

  y = 112;

  // Title & Metadata
  doc.setTextColor(16, 30, 49);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(brief.title || "Project Brief", margin, y);
  y += 18;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const metaParts = [
    brief.client_name ? `Client: ${brief.client_name}` : null,
    `Domain: ${(brief.domain || "").toUpperCase()}`,
    `Status: ${brief.status || "Draft"}`,
    `Generated: ${new Date().toLocaleDateString("en-IN")}`,
  ].filter(Boolean);
  doc.text(metaParts.join("   |   "), margin, y);
  y += 18;

  // Summary box
  if (brief.summary) {
    const lines = doc.splitTextToSize(brief.summary, pageWidth - margin * 2 - 20);
    const boxH = lines.length * 13 + 18;
    doc.setFillColor(244, 246, 249);
    doc.roundedRect(margin, y, pageWidth - margin * 2, boxH, 6, 6, "F");
    doc.setTextColor(30, 41, 59);
    doc.setFontSize(9.5);
    doc.text(lines, margin + 10, y + 16);
    y += boxH + 16;
  }

  // Confirmed Requirements
  if ((brief.confirmed || []).length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(13, 122, 108);
    doc.text("1. Confirmed Requirements (From Your Message)", margin, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Feature", "Client Quote", "Extra Cost"]],
      body: brief.confirmed.map((item) => [
        `${item.title}\n${item.description || ""}`.trim(),
        item.source_quote ? `"${item.source_quote}"` : "—",
        item.has_extra_amount && item.extra_amount ? pdfINR(item.extra_amount) : "Included",
      ]),
      headStyles: { fillColor: [13, 122, 108], fontSize: 9 },
      bodyStyles: { fontSize: 8.5, cellPadding: 6, textColor: [30, 41, 59] },
      columnStyles: { 0: { cellWidth: 250 }, 1: { cellWidth: 165 }, 2: { cellWidth: 85, halign: "right" } },
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  // Unclear Wording
  if ((brief.unclear || []).length > 0) {
    if (y > 680) { doc.addPage(); y = 44; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(180, 83, 9);
    doc.text("2. Points Needing Clarification", margin, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Point", "Why We Ask", "Extra Cost"]],
      body: brief.unclear.map((item) => [
        item.title,
        item.reason || "Needs confirmation",
        item.has_extra_amount && item.extra_amount ? pdfINR(item.extra_amount) : "—",
      ]),
      headStyles: { fillColor: [180, 83, 9], fontSize: 9 },
      bodyStyles: { fontSize: 8.5, cellPadding: 6, textColor: [30, 41, 59] },
      columnStyles: { 0: { cellWidth: 185 }, 1: { cellWidth: 230 }, 2: { cellWidth: 85, halign: "right" } },
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  // Missing Important Features
  if ((brief.missing || []).length > 0) {
    if (y > 680) { doc.addPage(); y = 44; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(185, 28, 28);
    doc.text("3. Important Recommended Additions (Missing Currently)", margin, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Feature", "Importance", "Why It Matters", "Extra Cost"]],
      body: brief.missing.map((item) => [
        item.title,
        `${item.importance || 75}%`,
        item.reason || "",
        item.has_extra_amount && item.extra_amount ? pdfINR(item.extra_amount) : "—",
      ]),
      headStyles: { fillColor: [185, 28, 28], fontSize: 9 },
      bodyStyles: { fontSize: 8.5, cellPadding: 6, textColor: [30, 41, 59] },
      columnStyles: { 0: { cellWidth: 155 }, 1: { cellWidth: 60, halign: "center" }, 2: { cellWidth: 205 }, 3: { cellWidth: 80, halign: "right" } },
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  // Optional / Advanced Upgrades
  if ((brief.optional || []).length > 0) {
    if (y > 680) { doc.addPage(); y = 44; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(59, 76, 202);
    doc.text("4. Optional Upgrade Ideas (Choose Yes / No / Later)", margin, y);
    y += 8;

    const optChoices = brief.client_response?.optional_choices || {};
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Upgrade", "How It Helps Your Business", "Extra Amount", "Choice"]],
      body: brief.optional.map((item) => [
        item.title,
        item.benefit || "",
        pdfINR(item.extra_amount),
        optChoices[item.id] ? optChoices[item.id].toUpperCase() : "☐ Yes  ☐ No  ☐ Later",
      ]),
      headStyles: { fillColor: [59, 76, 202], fontSize: 9 },
      bodyStyles: { fontSize: 8.5, cellPadding: 6, textColor: [30, 41, 59] },
      columnStyles: { 0: { cellWidth: 140 }, 1: { cellWidth: 190 }, 2: { cellWidth: 80, halign: "right" }, 3: { cellWidth: 95, halign: "center" } },
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  // Selected Reference Websites (up to 3)
  const selectedIds = new Set(brief.selected_reference_ids || []);
  const selectedRefs = (brief.suggested_references || [])
    .filter((r) => selectedIds.has(r.id))
    .slice(0, 3);

  if (selectedRefs.length > 0) {
    if (y > 680) { doc.addPage(); y = 44; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.setTextColor(16, 30, 49);
    doc.text("5. Example Websites for Visual Inspiration", margin, y);
    y += 8;

    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["Website", "Why It's Relevant", "Link"]],
      body: selectedRefs.map((ref) => [ref.title, ref.description || ref.tag || "", ref.url]),
      headStyles: { fillColor: [22, 38, 61], fontSize: 9 },
      bodyStyles: { fontSize: 8.5, cellPadding: 6, textColor: [30, 41, 59] },
      columnStyles: { 0: { cellWidth: 115 }, 1: { cellWidth: 230 }, 2: { cellWidth: 160, textColor: [59, 76, 202] } },
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  // Simple Client Questions
  if (y > 680) { doc.addPage(); y = 44; }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(16, 30, 49);
  doc.text("6. Quick Questions for You (Simple, No Tech Jargon)", margin, y);
  y += 10;

  if ((brief.questions || []).length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(13, 122, 108);
    doc.text("Everything is already explained clearly — no extra questions needed!", margin, y + 6);
    y += 26;
  } else {
    const answers = brief.client_response?.answers || {};
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [["#", "Question", "Options / Your Answer"]],
      body: brief.questions.map((q, idx) => [
        String(idx + 1),
        q.question,
        answers[q.id] || (q.options?.length ? q.options.join("  /  ") : "_______________________"),
      ]),
      headStyles: { fillColor: [22, 38, 61], fontSize: 9 },
      bodyStyles: { fontSize: 8.5, cellPadding: 6, textColor: [30, 41, 59] },
      columnStyles: { 0: { cellWidth: 24, halign: "center" }, 1: { cellWidth: 255 }, 2: { cellWidth: 226 } },
    });
    y = doc.lastAutoTable.finalY + 18;
  }

  // Pricing Summary
  const totals = brief.totals || {};
  if (y > 670) { doc.addPage(); y = 44; }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(16, 30, 49);
  doc.text("7. Estimate Summary", margin, y);
  y += 8;

  const summaryRows = [
    ["Base Project Quote (Core Scope)", pdfINR(totals.base_amount || brief.base_amount || 0)],
  ];
  if ((totals.custom_extras_total || 0) > 0) {
    summaryRows.push(["Specific Feature Extra Charges", pdfINR(totals.custom_extras_total)]);
  }
  summaryRows.push(["All Optional Upgrades (if all chosen)", pdfINR(totals.optional_total || 0)]);
  if ((totals.selected_optional_total || 0) > 0) {
    summaryRows.push(["Client-Selected Optional Upgrades", pdfINR(totals.selected_optional_total)]);
  }
  if ((totals.change_approved_total || 0) > 0) {
    summaryRows.push(["Approved Change Requests", pdfINR(totals.change_approved_total)]);
  }
  summaryRows.push(["Estimated Total (with selected add-ons)", pdfINR(totals.estimated_total_current || brief.base_amount || 0)]);

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    body: summaryRows,
    theme: "grid",
    bodyStyles: { fontSize: 9.5, cellPadding: 7 },
    columnStyles: { 0: { fontStyle: "bold", textColor: [30, 41, 59] }, 1: { halign: "right", fontStyle: "bold", textColor: [16, 30, 49] } },
    didParseCell(data) {
      if (data.row.index === summaryRows.length - 1) {
        data.cell.styles.fillColor = [239, 250, 247];
        data.cell.styles.textColor = [13, 122, 108];
      }
    },
  });
  y = doc.lastAutoTable.finalY + 18;

  // Freelancer note if any
  if (brief.client_note) {
    if (y > 720) { doc.addPage(); y = 44; }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(16, 30, 49);
    doc.text("Additional Note:", margin, y);
    y += 14;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    const nLines = doc.splitTextToSize(brief.client_note, pageWidth - margin * 2);
    doc.text(nLines, margin, y);
  }

  // Footer on every page
  const pageCount = doc.internal.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Generated with BriefReady  •  Any later additions outside this brief are quoted as separate change requests.   Page ${i} of ${pageCount}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 22,
      { align: "center" }
    );
  }

  const safeName = (brief.title || "briefready-brief")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  doc.save(`${safeName || "briefready-brief"}.pdf`);
}
