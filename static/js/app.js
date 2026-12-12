// Erasmus Helper (Team Red Thread): app shell (home screen, country selection, routing, module loading).
// Modules never need changes here: they are listed by /api/modules and loaded on demand.

const $ = (s) => document.querySelector(s);
const KEY = "rt.countries.v1";

const state = {
  countries: [],
  byCode: new Map(),
  modules: [],
  sel: loadSel(),          // { current: "MK", home: "BD" } codes or null
  active: null,            // currently mounted module { id, mod }
  pickerRole: null,
};

/* ---------- persistence ---------- */
function loadSel() {
  try { return { current: null, home: null, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; }
  catch { return { current: null, home: null }; }
}
function saveSel() {
  try { localStorage.setItem(KEY, JSON.stringify(state.sel)); } catch { /* private mode */ }
}
const country = (code) => (code ? state.byCode.get(code) || null : null);

/* ---------- context given to modules ---------- */
function makeStore(ns) {
  const k = (key) => `rt.mod.${ns}.${key}`;
  return {
    get(key, fallback = null) {
      try { const v = localStorage.getItem(k(key)); return v === null ? fallback : JSON.parse(v); }
      catch { return fallback; }
    },
    set(key, value) { try { localStorage.setItem(k(key), JSON.stringify(value)); } catch {} },
    remove(key) { try { localStorage.removeItem(k(key)); } catch {} },
  };
}
function makeCtx(id) {
  return {
    current: country(state.sel.current),
    home: country(state.sel.home),
    countries: state.countries,
    store: makeStore(id),
    navigate: (hash) => { location.hash = hash; },
    async api(path, opts = {}) {
      const res = await fetch(`/api/${id}${path.startsWith("/") ? path : "/" + path}`, opts);
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const type = res.headers.get("content-type") || "";
      return type.includes("application/json") ? res.json() : res.text();
    },
  };
}

/* ---------- home: countries ---------- */
const GLOBE = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/></svg>`;
const CHEVRON = `<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;

function renderCountryButton(role) {
  const btn = $(role === "current" ? "#btn-current" : "#btn-home");
  const c = country(state.sel[role]);
  btn.classList.toggle("is-empty", !c);
  btn.innerHTML = c
    ? `<span class="flag" aria-hidden="true">${c.flag}</span>
       <span class="country-text"><span class="country-name">${c.name}</span>
       <span class="country-meta">${c.currency} · ${c.currency_name}</span></span>${CHEVRON}`
    : `<span class="flag flag-empty" aria-hidden="true">${GLOBE}</span>
       <span class="country-text"><span class="country-name">Select country</span>
       <span class="country-meta">${role === "current" ? "Where you are now" : "Your currency at home"}</span></span>${CHEVRON}`;
}

function renderPair() {
  const c = country(state.sel.current), h = country(state.sel.home);
  const el = $("#pair");
  if (c && h) {
    el.innerHTML = c.currency === h.currency
      ? `Same currency: <b>${c.currency}</b>`
      : `Prices in <b>${c.currency}</b> will be shown in <b>${h.currency}</b>`;
  } else {
    el.textContent = "Choose both countries to get started.";
  }
  $("#btn-swap").disabled = !(state.sel.current || state.sel.home);
}

function renderCountries() {
  renderCountryButton("current");
  renderCountryButton("home");
  renderPair();
}

/* ---------- home: modules ---------- */
function renderGrid() {
  const grid = $("#grid");
  if (!state.modules.length) {
    grid.innerHTML = `<p class="empty">No modules available.</p>`;
    return;
  }
  const tiles = state.modules.filter((m) => m.home !== false);   // home:false = reached from inside another module
  grid.innerHTML = tiles.map((m, i) => `
    <a class="tile${m.featured ? " tile-featured" : ""}" href="#/m/${m.id}" style="--i:${i}">
      <span class="tile-icon"><svg viewBox="0 0 24 24" aria-hidden="true">${m.icon || ""}</svg></span>
      <span class="tile-title">${m.title}</span>
      ${m.subtitle ? `<span class="tile-sub">${m.subtitle}</span>` : ""}
    </a>`).join("");
}

/* ---------- country picker ---------- */
function openPicker(role) {
  state.pickerRole = role;
  $("#sheet-title").textContent = role === "current" ? "Current country" : "Home country";
  $("#sheet-search").value = "";
  renderList("");
  $("#sheet").hidden = false;
  $("#sheet-backdrop").hidden = false;
  requestAnimationFrame(() => document.body.classList.add("sheet-open"));
  setTimeout(() => $("#sheet-search").focus({ preventScroll: true }), 220);
}
function closePicker() {
  document.body.classList.remove("sheet-open");
  setTimeout(() => { $("#sheet").hidden = true; $("#sheet-backdrop").hidden = true; }, 220);
  const btn = $(state.pickerRole === "current" ? "#btn-current" : "#btn-home");
  state.pickerRole = null;
  btn && btn.focus({ preventScroll: true });
}
function norm(s) { return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase(); }
function renderList(q) {
  const query = norm(q.trim());
  const selected = state.sel[state.pickerRole];
  const items = state.countries.filter((c) =>
    !query || norm(c.name).includes(query) || c.code.toLowerCase() === query || c.currency.toLowerCase().includes(query));
  $("#sheet-list").innerHTML = items.length
    ? items.map((c) => `
      <li role="option" aria-selected="${c.code === selected}">
        <button class="opt${c.code === selected ? " is-selected" : ""}" data-code="${c.code}">
          <span class="flag" aria-hidden="true">${c.flag}</span>
          <span class="opt-name">${c.name}</span>
          <span class="opt-cur">${c.currency}</span>
        </button>
      </li>`).join("")
    : `<li class="none">No country matches “${q.replace(/[<>&]/g, "")}”.</li>`;
}
function choose(code) {
  state.sel[state.pickerRole] = code;
  saveSel();
  renderCountries();
  closePicker();
}

/* ---------- routing ---------- */
const PAGES = {
  acknowledgments: {
    title: "Acknowledgments",
    render(el) {
      el.innerHTML = `
        <section class="ack">
          <p><b>Erasmus Helper</b> was built by <b>Team Red Thread</b> at <b>АЈ ХАК · VEZILKA Hackathon 2026</b>, 12–13 December 2026, FINKI, Ss. Cyril and Methodius University in Skopje.</p>
          <h3>Thanks to</h3>
          <ul>
            <li><b>VEZILKA</b> for the models, data and infrastructure, and the mentors for their support.</li>
            <li><b>FINKI</b> (Faculty of Computer Science and Engineering) for hosting the hackathon.</li>
          </ul>
          <h3>Models (via the VEZILKA LiteLLM gateway)</h3>
          <ul><li>Qwen4 (chat and translation)</li><li>dots.mOCR and PaddleOCR (text recognition)</li></ul>
          <h3>Data</h3>
          <ul>
            <li>Country, currency and language data: Unicode CLDR.</li>
            <li>Embassies and consulates: © OpenStreetMap contributors (ODbL).</li>
            <li>Exchange rates, weather and travel advice: public sources, credited inside each feature.</li>
          </ul>
        </section>`;
    },
  },
};

async function route() {
  const hash = location.hash.replace(/^#\/?/, "");
  await unmountActive();
  if (!hash) return showHome();

  const [kind, id] = hash.split("/");
  if (kind === "m" && id) return showModule(id);
  if (PAGES[kind]) return showPage(PAGES[kind]);
  location.replace("#/");
}

function showHome() {
  $("#page").hidden = true;
  $("#home").hidden = false;
  renderCountries();
  document.title = "Erasmus Helper";
}

function setBar(title) {
  const c = country(state.sel.current), h = country(state.sel.home);
  $("#page-title").textContent = title;
  $("#page-pair").textContent = c || h ? `${c ? c.flag : "?"} → ${h ? h.flag : "?"}` : "";
  document.title = `${title} · Erasmus Helper`;
  $("#home").hidden = true;
  $("#page").hidden = false;
  window.scrollTo(0, 0);
}

function showPage(p) {
  setBar(p.title);
  p.render($("#page-body"));
}

async function showModule(id) {
  const meta = state.modules.find((m) => m.id === id);
  if (!meta) { location.replace("#/"); return; }
  setBar(meta.title);
  const body = $("#page-body");
  body.innerHTML = `<div class="loading" role="status"><span class="spinner"></span>Loading…</div>`;
  ensureCss(id);
  try {
    const mod = await import(meta.entry);
    body.innerHTML = "";
    const el = document.createElement("div");
    el.className = `module-root module-${id}`;
    body.appendChild(el);
    await mod.mount(el, makeCtx(id));
    state.active = { id, mod };
  } catch (err) {
    console.error(`[module ${id}]`, err);
    body.innerHTML = `<div class="error"><b>${meta.title}</b> could not be loaded.<br><small>${String(err.message || err).replace(/[<>&]/g, "")}</small></div>`;
  }
}

async function unmountActive() {
  if (!state.active) return;
  try { await state.active.mod.unmount?.(); } catch (e) { console.error(e); }
  state.active = null;
  $("#page-body").innerHTML = "";
}

function ensureCss(id) {
  if (document.getElementById(`css-${id}`)) return;
  const link = document.createElement("link");
  link.id = `css-${id}`;
  link.rel = "stylesheet";
  link.href = `/modules/${id}/module.css`;
  document.head.appendChild(link);
}

/* ---------- theme (light / dark, remembered) ---------- */
const prefersDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
function effectiveTheme() {
  const t = document.documentElement.dataset.theme;
  return t === "light" || t === "dark" ? t : (prefersDark() ? "dark" : "light");
}
function syncThemeColor() {
  const dark = effectiveTheme() === "dark";
  document.querySelector('meta[name="theme-color"]').setAttribute("content", dark ? "#0B1020" : "#164FFF");
  $("#btn-theme").setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
}
function toggleTheme() {
  const next = effectiveTheme() === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem("eh.theme", next); } catch {}
  syncThemeColor();
}
window.matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => syncThemeColor());

/* ---------- boot ---------- */
async function boot() {
  const [countries, modules] = await Promise.all([
    fetch("/api/countries").then((r) => r.json()),
    fetch("/api/modules").then((r) => r.json()).catch(() => []),
  ]);
  state.countries = countries;
  state.byCode = new Map(countries.map((c) => [c.code, c]));
  state.modules = modules;
  // Drop stored codes that no longer exist.
  for (const r of ["current", "home"]) if (state.sel[r] && !state.byCode.has(state.sel[r])) state.sel[r] = null;

  renderGrid();
  renderCountries();

  $("#btn-current").addEventListener("click", () => openPicker("current"));
  $("#btn-home").addEventListener("click", () => openPicker("home"));
  $("#btn-swap").addEventListener("click", () => {
    state.sel = { current: state.sel.home, home: state.sel.current };
    saveSel();
    renderCountries();
  });
  $("#sheet-close").addEventListener("click", closePicker);
  $("#sheet-backdrop").addEventListener("click", closePicker);
  $("#sheet-search").addEventListener("input", (e) => renderList(e.target.value));
  $("#sheet-list").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-code]");
    if (b) choose(b.dataset.code);
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && state.pickerRole) closePicker(); });
  $("#btn-back").addEventListener("click", () => { location.hash = "#/"; });
  $("#btn-theme").addEventListener("click", toggleTheme);
  syncThemeColor();
  window.addEventListener("hashchange", route);
  window.addEventListener("storage", (e) => { if (e.key === KEY) { state.sel = loadSel(); renderCountries(); } });

  document.body.classList.add("ready");
  route();
}

boot().catch((err) => {
  console.error(err);
  document.body.innerHTML = `<p style="padding:2rem;font-family:system-ui">Erasmus Helper could not start. Please reload.</p>`;
});
