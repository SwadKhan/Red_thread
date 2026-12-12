// Exchange module: public rate between current and home currency + two-way converter.
import { esc, money, when, needCountries } from "/static/js/ui.js";

export async function mount(el, ctx) {
  if (needCountries(el, ctx)) return;
  const a = ctx.current, b = ctx.home;
  el.innerHTML = `<section class="mod-exchange"><div class="loading" role="status"><span class="spinner"></span>Getting today's rate…</div></section>`;
  const root = el.firstElementChild;

  if (a.currency === b.currency) {
    root.innerHTML = `<div class="notice"><p><b>Same currency.</b></p><p>${a.name} and ${b.name} both use ${esc(a.currency)}, so no conversion is needed.</p></div>`;
    return;
  }

  let r;
  try {
    r = await ctx.api(`/rate?src=${a.currency}&dst=${b.currency}`);
  } catch (e) {
    root.innerHTML = `<div class="error">The exchange rate could not be loaded right now. Check your connection and try again.</div>`;
    return;
  }
  const rate = r.rate;
  const inv = 1 / rate;
  const fmt = (x) => (x >= 100 ? x.toFixed(2) : x >= 1 ? x.toFixed(4) : x.toPrecision(4));
  const quick = suggestAmounts(inv);

  root.innerHTML = `
    <div class="ex-rate card">
      <p class="ex-big">1 ${esc(a.currency)} = <b>${fmt(rate)}</b> ${esc(b.currency)}</p>
      <p class="ex-inv">1 ${esc(b.currency)} = ${fmt(inv)} ${esc(a.currency)}</p>
      <p class="muted">Source: ${r.source_url ? `<a href="${esc(r.source_url)}" target="_blank" rel="noopener">${esc(r.source)}</a>` : esc(r.source)}${r.updated ? ` · updated ${esc(when(r.updated))}` : ""}${r.stale ? " · may be out of date" : ""}</p>
    </div>

    <div class="ex-conv card">
      <label class="ex-field">
        <span>${a.flag} ${esc(a.currency_name)}</span>
        <input id="ex-a" inputmode="decimal" autocomplete="off" placeholder="0">
        <em>${esc(a.currency)}</em>
      </label>
      <label class="ex-field">
        <span>${b.flag} ${esc(b.currency_name)}</span>
        <input id="ex-b" inputmode="decimal" autocomplete="off" placeholder="0">
        <em>${esc(b.currency)}</em>
      </label>
      <div class="ex-quick">
        ${quick.map((q) => `<button data-q="${q}">${money(q, a.currency)}</button>`).join("")}
      </div>
    </div>
    <p class="muted ex-note">Mid-market rate. Exchange offices and card payments usually give a slightly worse rate.</p>`;

  const ia = root.querySelector("#ex-a"), ib = root.querySelector("#ex-b");
  const num = (s) => parseFloat(String(s).replace(/\s/g, "").replace(",", "."));
  const out = (x) => (Number.isFinite(x) ? (Math.round(x * 100) / 100).toString() : "");
  ia.addEventListener("input", () => { const v = num(ia.value); ib.value = ia.value ? out(v * rate) : ""; ctx.store.set("last", ia.value); });
  ib.addEventListener("input", () => { const v = num(ib.value); ia.value = ib.value ? out(v * inv) : ""; });
  root.querySelectorAll("[data-q]").forEach((btn) => btn.addEventListener("click", () => { ia.value = btn.dataset.q; ia.dispatchEvent(new Event("input")); }));
  const last = ctx.store.get("last", "");
  ia.value = last || String(quick[1]);
  ia.dispatchEvent(new Event("input"));
}

// Round, everyday amounts in the local currency (about 5, 20, 50 home-currency units).
function suggestAmounts(localPerHome) {
  const nice = (x) => { const p = 10 ** Math.floor(Math.log10(x)); return Math.round(x / p) * p; };
  return [5, 20, 50].map((h) => nice(h * localPerHome));
}
