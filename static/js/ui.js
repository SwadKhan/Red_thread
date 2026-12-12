// Small shared helpers for module screens.

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function money(value, currency, opts = {}) {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency, maximumFractionDigits: value >= 100 ? 0 : 2, ...opts }).format(value);
  } catch {
    return `${Number(value).toFixed(2)} ${currency}`;
  }
}

export function when(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function needCountries(el, ctx, need = ["current", "home"]) {
  const missing = need.filter((k) => !ctx[k]);
  if (!missing.length) return false;
  el.innerHTML = `
    <div class="notice">
      <p><b>Choose your countries first.</b></p>
      <p>${missing.map((m) => (m === "current" ? "Current country" : "Home country")).join(" and ")} ${missing.length > 1 ? "are" : "is"} not set yet.</p>
      <a class="btn" href="#/">Go to home screen</a>
    </div>`;
  return true;
}
