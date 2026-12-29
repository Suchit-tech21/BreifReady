// Whole days from today (local time) to a YYYY-MM-DD date.
export function daysLeft(due) {
  const [y, m, d] = due.split("-").map(Number);
  const now = new Date();
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}

export function dueLabel(entry) {
  if (!entry) return "";
  if (entry.done) return "Delivered";
  const n = daysLeft(entry.due);
  if (n < 0) return `Overdue by ${-n} day${n === -1 ? "" : "s"}`;
  if (n === 0) return "Due today";
  return `${n} day${n === 1 ? "" : "s"} left`;
}

export const isUrgent = (entry) => Boolean(entry) && !entry.done && daysLeft(entry.due) <= 2;

// Nearest deadline first; delivered and undated projects go last.
export function sortByDeadline(briefs, deadlines) {
  const key = (b) => {
    const e = deadlines[b.id];
    return !e ? "A" : e.done ? "B" : "0" + e.due;
  };
  const rank = (b) => (key(b) === "A" ? 1 : key(b) === "B" ? 2 : 0);
  return [...briefs].sort((a, b) => rank(a) - rank(b) || key(a).localeCompare(key(b)));
}
