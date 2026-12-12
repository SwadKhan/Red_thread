// Weather module: current weather and the next days for a city in the current country (Open-Meteo, no key).
import { esc, needCountries } from "/static/js/ui.js";

const CAPITALS = {
  MK: "Skopje", AL: "Tirana", RS: "Belgrade", XK: "Pristina", BG: "Sofia", GR: "Athens", TR: "Ankara", ME: "Podgorica",
  BA: "Sarajevo", HR: "Zagreb", SI: "Ljubljana", HU: "Budapest", RO: "Bucharest", AT: "Vienna", DE: "Berlin", FR: "Paris",
  IT: "Rome", ES: "Madrid", PT: "Lisbon", NL: "Amsterdam", BE: "Brussels", LU: "Luxembourg", CH: "Bern", GB: "London",
  IE: "Dublin", DK: "Copenhagen", SE: "Stockholm", NO: "Oslo", FI: "Helsinki", PL: "Warsaw", CZ: "Prague", SK: "Bratislava",
  UA: "Kyiv", MD: "Chisinau", EE: "Tallinn", LV: "Riga", LT: "Vilnius", CY: "Nicosia", MT: "Valletta", IS: "Reykjavik",
  US: "Washington", CA: "Ottawa", MX: "Mexico City", BR: "Brasilia", AR: "Buenos Aires", BD: "Dhaka", IN: "New Delhi",
  PK: "Islamabad", NP: "Kathmandu", LK: "Colombo", CN: "Beijing", JP: "Tokyo", KR: "Seoul", ID: "Jakarta", MY: "Kuala Lumpur",
  SG: "Singapore", TH: "Bangkok", VN: "Hanoi", PH: "Manila", AU: "Canberra", NZ: "Wellington", AE: "Abu Dhabi", SA: "Riyadh",
  QA: "Doha", EG: "Cairo", MA: "Rabat", TN: "Tunis", NG: "Abuja", KE: "Nairobi", ZA: "Pretoria", IR: "Tehran", IL: "Jerusalem",
  JO: "Amman", LB: "Beirut", GE: "Tbilisi", AM: "Yerevan", AZ: "Baku", KZ: "Astana", UZ: "Tashkent",
};

const WMO = {
  0: ["Clear sky", "☀️"], 1: ["Mainly clear", "🌤️"], 2: ["Partly cloudy", "⛅"], 3: ["Overcast", "☁️"],
  45: ["Fog", "🌫️"], 48: ["Freezing fog", "🌫️"], 51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Heavy drizzle", "🌧️"],
  56: ["Freezing drizzle", "🌧️"], 57: ["Freezing drizzle", "🌧️"], 61: ["Light rain", "🌦️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"],
  66: ["Freezing rain", "🌧️"], 67: ["Freezing rain", "🌧️"], 71: ["Light snow", "🌨️"], 73: ["Snow", "🌨️"], 75: ["Heavy snow", "❄️"],
  77: ["Snow grains", "🌨️"], 80: ["Rain showers", "🌦️"], 81: ["Rain showers", "🌧️"], 82: ["Violent showers", "⛈️"],
  85: ["Snow showers", "🌨️"], 86: ["Heavy snow showers", "❄️"], 95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm, hail", "⛈️"], 99: ["Thunderstorm, hail", "⛈️"],
};
const wmo = (c) => WMO[c] || ["—", "🌡️"];

export async function mount(el, ctx) {
  if (needCountries(el, ctx, ["current"])) return;
  const c = ctx.current;
  const fahrenheit = ctx.home && ["US", "LR", "MM"].includes(ctx.home.code);
  el.innerHTML = `
    <section class="mod-weather">
      <form class="wx-search" autocomplete="off">
        <input name="q" placeholder="City in ${esc(c.name)}" aria-label="City">
        <button class="btn" type="submit">Search</button>
        <button class="btn" type="button" id="wx-geo" title="Use my location" aria-label="Use my location">
          <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>
        </button>
      </form>
      <ul class="wx-results" hidden></ul>
      <div id="wx-body"></div>
      <p class="muted wx-src">Weather data: <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a></p>
    </section>`;
  const root = el.firstElementChild;
  const body = root.querySelector("#wx-body");
  const results = root.querySelector(".wx-results");

  const saved = ctx.store.get(`place.${c.code}`);
  if (saved) show(saved);
  else if (CAPITALS[c.code]) pickFirst(CAPITALS[c.code]);
  else body.innerHTML = `<div class="notice"><p>Search for a city in ${esc(c.name)}, or use your location.</p></div>`;

  root.querySelector(".wx-search").addEventListener("submit", async (e) => {
    e.preventDefault();
    const q = e.target.q.value.trim();
    if (!q) return;
    const list = await geocode(q).catch(() => []);
    results.hidden = false;
    results.innerHTML = list.length
      ? list.map((p, i) => `<li><button data-i="${i}">${esc(p.name)}<span>${esc([p.admin1, p.country].filter(Boolean).join(", "))}</span></button></li>`).join("")
      : `<li class="muted">No places found in ${esc(c.name)}.</li>`;
    results.querySelectorAll("[data-i]").forEach((b) => b.addEventListener("click", () => {
      results.hidden = true;
      choose(list[+b.dataset.i]);
    }));
  });

  root.querySelector("#wx-geo").addEventListener("click", () => {
    if (!navigator.geolocation) return;
    body.innerHTML = `<div class="loading"><span class="spinner"></span>Finding your location…</div>`;
    navigator.geolocation.getCurrentPosition(
      (pos) => choose({ name: "Your location", latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => { body.innerHTML = `<div class="error">Location is not available. Search for a city instead.</div>`; },
      { timeout: 10000, maximumAge: 600000 },
    );
  });

  async function geocode(q) {
    const u = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=en&format=json&countryCode=${c.code}`;
    const d = await fetch(u).then((r) => r.json());
    return d.results || [];
  }
  async function pickFirst(q) {
    body.innerHTML = `<div class="loading"><span class="spinner"></span>Loading weather…</div>`;
    const list = await geocode(q).catch(() => []);
    if (list[0]) choose(list[0]);
    else body.innerHTML = `<div class="notice"><p>Search for a city in ${esc(c.name)}.</p></div>`;
  }
  function choose(p) {
    const place = { name: p.name, latitude: p.latitude, longitude: p.longitude, admin1: p.admin1 || "" };
    ctx.store.set(`place.${c.code}`, place);
    show(place);
  }

  async function show(place) {
    body.innerHTML = `<div class="loading"><span class="spinner"></span>Loading weather…</div>`;
    const u = new URL("https://api.open-meteo.com/v1/forecast");
    u.search = new URLSearchParams({
      latitude: place.latitude, longitude: place.longitude, timezone: "auto", forecast_days: "6",
      current: "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
      daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
      ...(fahrenheit ? { temperature_unit: "fahrenheit", wind_speed_unit: "mph" } : {}),
    });
    let d;
    try { d = await fetch(u).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }); }
    catch { body.innerHTML = `<div class="error">Weather could not be loaded right now.</div>`; return; }
    const cur = d.current, day = d.daily, unit = fahrenheit ? "°F" : "°C", wind = fahrenheit ? "mph" : "km/h";
    const [label, icon] = wmo(cur.weather_code);
    const dayName = (iso, i) => i === 0 ? "Today" : new Date(iso + "T12:00").toLocaleDateString(undefined, { weekday: "short" });
    body.innerHTML = `
      <div class="wx-now card">
        <p class="wx-place">${esc(place.name)}${place.admin1 && place.admin1 !== place.name ? `, ${esc(place.admin1)}` : ""}</p>
        <div class="wx-main"><span class="wx-icon" aria-hidden="true">${icon}</span><span class="wx-temp">${Math.round(cur.temperature_2m)}${unit}</span></div>
        <p class="wx-label">${label}</p>
        <div class="wx-facts">
          <span>Feels like <b>${Math.round(cur.apparent_temperature)}${unit}</b></span>
          <span>Humidity <b>${cur.relative_humidity_2m}%</b></span>
          <span>Wind <b>${Math.round(cur.wind_speed_10m)} ${wind}</b></span>
        </div>
      </div>
      <ul class="wx-days card">
        ${day.time.map((t, i) => `
          <li>
            <span class="wx-d">${dayName(t, i)}</span>
            <span class="wx-di" title="${wmo(day.weather_code[i])[0]}">${wmo(day.weather_code[i])[1]}</span>
            <span class="wx-dp">${day.precipitation_probability_max[i] ?? 0}%</span>
            <span class="wx-dt"><b>${Math.round(day.temperature_2m_max[i])}°</b> ${Math.round(day.temperature_2m_min[i])}°</span>
          </li>`).join("")}
      </ul>`;
  }
}
