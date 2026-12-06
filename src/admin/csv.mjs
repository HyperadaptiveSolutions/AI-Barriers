// CSV for the admin panel's downloads. A cell that starts with = + - @ (or a tab) is
// prefixed with ' so a spreadsheet never runs it as a formula: participants typed these fields.
const cell = (v) => {
  let s = v == null ? "" : Array.isArray(v) ? v.join("; ") : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export function toCsv(header, rows) {
  return [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n") + "\r\n";
}
