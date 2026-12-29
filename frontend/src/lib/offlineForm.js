// Builds a self-contained client form that opens in any browser.
const esc = (v) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const box = (type, name, value, label) =>
  `<label><input type="${type}" name="${name}" value="${esc(value)}"> ${esc(label)}</label>`;

export function buildFormHtml(brief) {
  const questions = (brief.questions || [])
    .map((q, n) => {
      const inputs = (q.options || []).length
        ? q.options.map((o) => box("radio", `q${n}`, o, o)).join("")
        : "";
      return `<fieldset data-q="${esc(q.question)}"><legend>${n + 1}. ${esc(q.question)}</legend>${inputs}<textarea rows="2" placeholder="Your own answer or note"></textarea></fieldset>`;
    })
    .join("");
  const extras = (brief.optional || [])
    .map((o) => {
      const label = `${o.title} (+₹${Number(o.extra_amount || 0).toLocaleString("en-IN")})`;
      return box("checkbox", "extra", label, label);
    })
    .join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(brief.title)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:640px;margin:auto;padding:16px}fieldset{margin:0 0 16px}label{display:block;padding:6px 0}textarea{width:100%;box-sizing:border-box}button{padding:12px 18px}</style>
</head><body>
<h1>${esc(brief.title)}</h1>
<p>Tick your answers, press the button, then send the copied text to us.</p>
${questions || "<p>No questions pending.</p>"}
${extras ? `<fieldset data-q="Optional extras"><legend>Optional extras</legend>${extras}</fieldset>` : ""}
<button id="go">Copy my answers</button>
<p id="status"></p>
<textarea id="out" rows="10" readonly hidden></textarea>
<script>
document.getElementById("go").onclick = function () {
  var lines = [document.title, ""];
  document.querySelectorAll("fieldset").forEach(function (f) {
    var picked = Array.from(f.querySelectorAll("input:checked")).map(function (i) { return i.value; });
    var note = f.querySelector("textarea");
    if (note && note.value.trim()) picked.push(note.value.trim());
    lines.push(f.dataset.q + ": " + (picked.join(", ") || "Not answered"));
  });
  var out = document.getElementById("out");
  var status = document.getElementById("status");
  out.hidden = false;
  out.value = lines.join("\\n");
  out.select();
  var ok = false;
  try { ok = document.execCommand("copy"); } catch (e) {}
  status.textContent = ok ? "Copied. Paste it into WhatsApp or email." : "Select the text below and copy it.";
};
</script>
</body></html>`;
}

export function downloadForm(brief) {
  const url = URL.createObjectURL(new Blob([buildFormHtml(brief)], { type: "text/html" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "client-form.html";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
