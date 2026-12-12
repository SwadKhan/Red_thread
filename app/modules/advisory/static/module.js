// Advisory module: official public travel advice for the current country.
import { esc, when, needCountries } from "/static/js/ui.js";

const LEVELS = {
  1: ["Exercise normal precautions", "l1"], 2: ["Exercise increased caution", "l2"],
  3: ["Reconsider travel", "l3"], 4: ["Do not travel", "l4"],
};

export async function mount(el, ctx) {
  if (needCountries(el, ctx, ["current"])) return;
  const c = ctx.current;
  el.innerHTML = `<section class="mod-advisory"><div class="loading" role="status"><span class="spinner"></span>Loading official advice for ${esc(c.name)}…</div></section>`;
  const root = el.firstElementChild;

  let d;
  try { d = await ctx.api(`/advice?country=${c.code}`); }
  catch { root.innerHTML = `<div class="error">Travel advice could not be loaded right now. Try again later.</div>`; return; }

  if (!d.fcdo && !d.state) {
    root.innerHTML = `<div class="notice"><p><b>No official advice found for ${esc(c.name)}.</b></p><p>Check your own government's travel advice website.</p></div>`;
    return;
  }

  const s = d.state;
  const lvl = s && s.level ? LEVELS[s.level] : null;
  const parts = d.fcdo ? d.fcdo.parts : [];
  const firstOpen = parts.findIndex((p) => /warning|summary|safety/i.test(p.title || ""));

  root.innerHTML = `
    <div class="adv-head card">
      <p class="adv-country">${c.flag} ${esc(c.name)}</p>
      ${s ? `
        <div class="adv-level ${lvl ? lvl[1] : ""}">
          <span class="adv-num">${s.level ? `Level ${s.level}` : "Advisory"}</span>
          <span>${esc(s.label || (lvl ? lvl[0] : ""))}</span>
        </div>
        <p class="muted">U.S. Department of State${s.updated ? ` · ${esc(when(s.updated))}` : ""}${s.url ? ` · <a href="${esc(s.url)}" target="_blank" rel="noopener">source</a>` : ""}</p>` : ""}
      ${d.fcdo ? `
        <p class="muted">UK FCDO travel advice${d.fcdo.updated ? ` · updated ${esc(when(d.fcdo.updated))}` : ""} · <a href="${esc(d.fcdo.url)}" target="_blank" rel="noopener">source</a></p>
        ${d.fcdo.change ? `<p class="adv-change">Latest update: ${esc(d.fcdo.change)}</p>` : ""}` : ""}
    </div>

    ${parts.length ? `
    <div class="adv-parts">
      ${parts.map((p, i) => `
        <details class="adv-part" ${i === (firstOpen < 0 ? 0 : firstOpen) ? "open" : ""}>
          <summary>${esc(p.title)}</summary>
          <div class="adv-body">${p.html}</div>
        </details>`).join("")}
    </div>` : ""}

    <p class="muted adv-note">Official advice from the UK and US governments. Your own government's advice may differ. In an emergency in Europe, call <b>112</b>.</p>
    ${d.errors && d.errors.length ? `<p class="muted">${d.errors.map(esc).join(" · ")}</p>` : ""}`;

  // Links inside the advice open in a new tab.
  root.querySelectorAll(".adv-body a").forEach((a) => { a.target = "_blank"; a.rel = "noopener noreferrer"; });
}
