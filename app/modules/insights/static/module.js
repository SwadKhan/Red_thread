// Insights module: stats from History (last 3 months at most) + a small assistant about your purchases.
import { history } from "/static/js/history-store.js";
import { esc, money } from "/static/js/ui.js";

const DAYS = 90;
const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const PARTS = [["Morning", 5, 12], ["Afternoon", 12, 17], ["Evening", 17, 22], ["Night", 22, 29]];
let onChange = null;
let chatLog = [];

export function mount(el, ctx) {
  const render = () => draw(el, ctx);
  onChange = render;
  window.addEventListener("rt:history", onChange);
  render();
}

export function unmount() {
  if (onChange) window.removeEventListener("rt:history", onChange);
  onChange = null;
}

function recent() {
  const since = Date.now() - DAYS * 864e5;
  return history.all().filter((e) => e.scanned_at && new Date(e.scanned_at).getTime() >= since);
}

function draw(el, ctx) {
  const items = recent();
  if (!items.length) {
    el.innerHTML = `
      <section class="mod-insights">
        <div class="notice">
          <p><b>No data yet.</b></p>
          <p>Insights use the items you save from Scan (up to the last 3 months).</p>
          <a class="btn btn-primary" href="#/m/scanner">Open Scan</a>
        </div>
      </section>`;
    return;
  }

  // Use the most common home currency for totals; items saved with another home currency are counted separately.
  const byHome = count(items, (e) => e.home_currency || "?");
  const H = [...byHome.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const main = items.filter((e) => e.home_currency === H && typeof e.price_home === "number");
  const other = items.length - main.length;

  const times = main.map((e) => new Date(e.scanned_at).getTime());
  const first = new Date(Math.min(...times)), last = new Date(Math.max(...times));
  const spanDays = Math.max(1, Math.round((last - first) / 864e5) + 1);
  const total = sum(main, (e) => e.price_home);
  const activeDays = new Set(main.map((e) => e.scanned_at.slice(0, 10))).size;

  const months = groupSum(main, (e) => e.scanned_at.slice(0, 7), (e) => e.price_home);
  const monthKeys = [...months.keys()].sort();
  const countries = [...groupSum(main, (e) => `${e.flag || ""} ${e.country_name || e.country}`, (e) => e.price_home)].sort((a, b) => b[1] - a[1]);
  // Five different items, each shown at the highest price you paid for it.
  const topMap = new Map();
  main.forEach((e) => {
    const k = (e.translated || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
    if (!topMap.has(k) || topMap.get(k).price_home < e.price_home) topMap.set(k, e);
  });
  const top = [...topMap.values()].sort((a, b) => b.price_home - a.price_home).slice(0, 5);
  const freq = [...groupItems(main)].filter(([, g]) => g.n >= 2).sort((a, b) => b[1].n - a[1].n || b[1].total - a[1].total).slice(0, 5);
  const week = WEEK.map((_, i) => sum(main.filter((e) => (new Date(e.scanned_at).getDay() + 6) % 7 === i), (e) => e.price_home));
  const parts = PARTS.map(([, a, b]) => sum(main.filter((e) => { const h = new Date(e.scanned_at).getHours(); const hh = h < 5 ? h + 24 : h; return hh >= a && hh < b; }), (e) => e.price_home));
  const busiestDay = WEEK[week.indexOf(Math.max(...week))];
  const busiestPart = PARTS[parts.indexOf(Math.max(...parts))][0].toLowerCase();

  const fmtD = (d) => d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  const monthName = (k) => new Date(k + "-15").toLocaleDateString(undefined, { month: "short", year: "2-digit" });

  el.innerHTML = `
    <section class="mod-insights">
      <p class="muted in-range">Based on <b>${main.length}</b> saved item${main.length === 1 ? "" : "s"} from ${fmtD(first)} to ${fmtD(last)}${spanDays < DAYS ? "" : " (last 3 months)"} · totals in ${esc(H)}${other ? ` · ${other} item${other === 1 ? "" : "s"} in another home currency not counted` : ""}</p>

      <div class="in-kpis">
        <div class="card kpi"><span>Total</span><b>${money(total, H)}</b></div>
        <div class="card kpi"><span>Per active day</span><b>${money(total / activeDays, H)}</b></div>
        <div class="card kpi"><span>Items</span><b>${main.length}</b></div>
        <div class="card kpi"><span>Avg per item</span><b>${money(total / main.length, H)}</b></div>
      </div>

      ${monthKeys.length > 1 ? `
      <div class="card in-block">
        <h3>By month</h3>
        ${bars(monthKeys.map((k) => [monthName(k), months.get(k)]), H)}
      </div>` : ""}

      <div class="card in-block">
        <h3>Most expensive items</h3>
        <ol class="in-top">
          ${top.map((e) => `
            <li><span class="t-name">${esc(e.translated)}<small>${e.flag || ""} ${esc(fmtD(new Date(e.scanned_at)))}</small></span>
            <span class="t-price">${money(e.price_home, H)}<small>${money(e.price, e.currency)}</small></span></li>`).join("")}
        </ol>
      </div>

      ${freq.length ? `
      <div class="card in-block">
        <h3>You buy these most</h3>
        <ul class="in-freq">
          ${freq.map(([, g]) => `<li><span>${esc(g.name)}</span><span><b>${g.n}×</b> · ${money(g.total, H)}</span></li>`).join("")}
        </ul>
      </div>` : ""}

      <div class="card in-block">
        <h3>Your habits</h3>
        <p class="in-insight">You spend most on <b>${busiestDay}s</b>, mostly in the <b>${busiestPart}</b>.</p>
        <div class="in-two">
          <div><p class="in-sub">Day of week</p>${bars(WEEK.map((d, i) => [d, week[i]]), H, true)}</div>
          <div><p class="in-sub">Time of day</p>${bars(PARTS.map(([n], i) => [n, parts[i]]), H, true)}</div>
        </div>
        <p class="muted">Based on when you scanned each item.</p>
      </div>

      ${countries.length > 1 ? `
      <div class="card in-block">
        <h3>By country</h3>
        ${bars(countries, H)}
      </div>` : ""}

      <div class="card in-chat">
        <h3>Ask about your spending</h3>
        <div class="chat-log" id="in-log" aria-live="polite">
          ${chatLog.length ? chatLog.map(bubble).join("") : `<p class="muted">Ask anything about your saved purchases. Answers use only your own data.</p>`}
        </div>
        <div class="chat-suggest">
          ${["What did I spend the most on?", "How much did I spend this week?", "How much do I spend on coffee?"].map((q) => `<button data-q="${esc(q)}">${esc(q)}</button>`).join("")}
        </div>
        <form class="chat-form" id="in-form" autocomplete="off">
          <input name="q" maxlength="500" placeholder="Ask a question…" aria-label="Your question">
          <button class="btn btn-primary" type="submit" aria-label="Send">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-3-7z"/></svg>
          </button>
        </form>
        <p class="muted">Your question and your last 3 months of items are sent to our VEZILKA model to answer, and are not stored.</p>
      </div>
    </section>`;

  const form = el.querySelector("#in-form");
  const log = el.querySelector("#in-log");
  const askQ = async (q) => {
    q = q.trim();
    if (!q || form.dataset.busy) return;
    form.dataset.busy = "1";
    chatLog.push({ q, a: null });
    log.innerHTML = chatLog.map(bubble).join("");
    log.scrollTop = log.scrollHeight;
    form.q.value = "";
    try {
      const rows = main.slice(0, 400).map((e) => ({
        date: e.scanned_at, country: e.country_name || e.country, item: e.translated, original: e.original || "",
        price: e.price, currency: e.currency, price_home: e.price_home, home_currency: e.home_currency,
      }));
      const res = await fetch("/api/insights/ask", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, rows, history: chatLog.filter((t) => t.a).slice(-3), today: new Date().toString().slice(0, 24) }),
      });
      const data = await res.json().catch(() => ({}));
      chatLog[chatLog.length - 1].a = res.ok ? data.answer : (data.detail || "Sorry, something went wrong.");
    } catch {
      chatLog[chatLog.length - 1].a = "Could not reach the assistant. Check your connection.";
    } finally {
      delete form.dataset.busy;
      if (log.isConnected) { log.innerHTML = chatLog.map(bubble).join(""); log.scrollTop = log.scrollHeight; }
    }
  };
  form.addEventListener("submit", (e) => { e.preventDefault(); askQ(form.q.value); });
  el.querySelectorAll("[data-q]").forEach((b) => b.addEventListener("click", () => askQ(b.dataset.q)));
}

function bubble(t) {
  return `<div class="msg me">${esc(t.q)}</div>` +
    (t.a === null ? `<div class="msg ai typing"><span></span><span></span><span></span></div>` : `<div class="msg ai">${md(t.a)}</div>`);
}

// Minimal, safe formatting for answers: escape first, then **bold** and "- " bullets.
function md(text) {
  const lines = esc(text).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").split("\n");
  let html = "", inList = false;
  for (const line of lines) {
    const m = line.match(/^\s*[-*•]\s+(.*)/);
    if (m) { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${m[1]}</li>`; continue; }
    if (inList) { html += "</ul>"; inList = false; }
    html += line.trim() ? `<p>${line}</p>` : "";
  }
  return html + (inList ? "</ul>" : "");
}

function bars(rows, cur, compact = false) {
  const max = Math.max(...rows.map((r) => r[1]), 1e-9);
  return `<ul class="bars${compact ? " compact" : ""}">${rows.map(([label, v]) => `
    <li><span class="b-label">${esc(label)}</span><span class="b-track"><span class="b-fill" style="width:${Math.max(2, (v / max) * 100).toFixed(1)}%"></span></span><span class="b-val">${v ? money(v, cur, { maximumFractionDigits: 0 }) : "–"}</span></li>`).join("")}</ul>`;
}

const sum = (list, f) => list.reduce((s, e) => s + (Number(f(e)) || 0), 0);
function count(list, key) { const m = new Map(); list.forEach((e) => m.set(key(e), (m.get(key(e)) || 0) + 1)); return m; }
function groupSum(list, key, val) { const m = new Map(); list.forEach((e) => m.set(key(e), (m.get(key(e)) || 0) + (Number(val(e)) || 0))); return m; }
function groupItems(list) {
  const m = new Map();
  list.forEach((e) => {
    const k = (e.translated || "").toLowerCase().replace(/\(.*?\)/g, "").replace(/\s+/g, " ").trim();
    if (!k) return;
    const g = m.get(k) || { name: e.translated.replace(/\s*\(.*?\)\s*/g, " ").trim(), n: 0, total: 0 };
    g.n += 1; g.total += e.price_home || 0;
    m.set(k, g);
  });
  return m;
}
