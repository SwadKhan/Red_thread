// Shared scan history, kept on this device only (localStorage). Used by Scan (writes) and History (reads).
// Entry: { id, country, country_name, flag, original, translated, unit, price, currency,
//          price_home, home_currency, rate, rate_source, scanned_at, kind }

const KEY = "rt.history.v1";
const MAX = 2000;

function read() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; }
  catch { return []; }
}
function write(list) {
  localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX)));
  window.dispatchEvent(new CustomEvent("rt:history"));
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));

export const history = {
  all() { return read(); },
  add(entries) {
    const now = read();
    const stamped = entries.map((e) => ({ id: uid(), ...e }));
    write([...stamped, ...now]);
    return stamped.length;
  },
  remove(id) { write(read().filter((e) => e.id !== id)); },
  clear() { write([]); },
};
