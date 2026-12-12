// Embassy module: your home country's embassy or consulate in the current country, with a Google Maps button.
import { esc, needCountries } from "/static/js/ui.js";

let aborted = false;

export function mount(el, ctx) {
  if (needCountries(el, ctx)) return;
  aborted = false;
  const { current: cur, home } = ctx;

  const load = async () => {
    el.innerHTML = `
      <section class="mod-embassy">
        <p class="em-pair">${home.flag} ${esc(home.name)} <span>in</span> ${cur.flag} ${esc(cur.name)}</p>
        <div class="loading" role="status"><span class="spinner"></span>Finding your embassy…</div>
      </section>`;
    let data;
    try {
      data = await ctx.api(`/find?home=${encodeURIComponent(home.code)}&current=${encodeURIComponent(cur.code)}`);
    } catch {
      if (aborted) return;
      el.innerHTML = `
        <section class="mod-embassy">
          <div class="error">The embassy list could not be loaded right now. Try again, or search on Google Maps.</div>
          <button class="btn em-retry" id="em-retry">Try again</button>
          ${searchBtn(home, cur)}
        </section>`;
      el.querySelector("#em-retry").addEventListener("click", load);
      return;
    }
    if (aborted) return;
    el.innerHTML = `<section class="mod-embassy">${view(data, home, cur)}</section>`;
  };
  load();
}

export function unmount() { aborted = true; }

const PIN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>`;

function searchBtn(home, cur) {
  const q = encodeURIComponent(`Embassy of ${home.name} in ${cur.name}`);
  return `<a class="btn em-map" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener noreferrer">${PIN} Search on Google Maps</a>`;
}

function view(data, home, cur) {
  const pair = `<p class="em-pair">${home.flag} ${esc(home.name)} <span>in</span> ${cur.flag} ${esc(cur.name)}</p>`;
  if (data.same) {
    return `${pair}<div class="notice"><p><b>You are in your home country.</b></p><p>Change your current or home country on the home screen to find an embassy abroad.</p></div>`;
  }
  if (!data.missions.length) {
    return `${pair}
      <div class="notice">
        <p><b>Not available.</b></p>
        <p>No ${esc(home.name)} embassy or consulate in ${esc(cur.name)} was found. ${esc(home.name)} may cover ${esc(cur.name)} from an embassy in a neighbouring country; check your foreign ministry's website.</p>
      </div>
      ${searchBtn(home, cur)}
      <p class="muted em-src">Data: © OpenStreetMap contributors</p>`;
  }
  return `${pair}
    <ul class="em-list">
      ${data.missions.map((m) => `
        <li class="card em-card">
          <span class="em-kind">${esc(m.kind)}</span>
          <h3 class="em-name">${esc(m.name)}</h3>
          ${m.address ? `<p class="em-line">${esc(m.address)}</p>` : ""}
          ${m.hours ? `<p class="em-line em-muted">Hours: ${esc(m.hours)}</p>` : ""}
          ${m.phone ? `<p class="em-line"><a href="tel:${esc(m.phone.replace(/[^\d+]/g, ""))}">${esc(m.phone)}</a></p>` : ""}
          ${m.email ? `<p class="em-line"><a href="mailto:${esc(m.email)}">${esc(m.email)}</a></p>` : ""}
          ${m.website ? `<p class="em-line"><a href="${esc(m.website)}" target="_blank" rel="noopener noreferrer">Website</a></p>` : ""}
          <a class="btn btn-primary em-map" href="https://www.google.com/maps/search/?api=1&query=${m.lat},${m.lon}" target="_blank" rel="noopener noreferrer">
            ${PIN} View on Google Maps
          </a>
        </li>`).join("")}
    </ul>
    <p class="muted em-src">Data: © OpenStreetMap contributors. Check opening hours with the embassy before you go.</p>`;
}
