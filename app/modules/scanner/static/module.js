// Scan module: photo -> items translated, prices converted -> save to History.
import { history } from "/static/js/history-store.js";
import { esc, money, when, needCountries } from "/static/js/ui.js";

const MAX_SIDE = 1600;
let aborter = null;

export function mount(el, ctx) {
  if (needCountries(el, ctx)) return;
  const { current: cur, home } = ctx;
  const homeLang = home.language_name || "English";
  const langs = [...new Set([homeLang, "English"])];
  let target = ctx.store.get("target", langs[0]);
  if (!langs.includes(target)) target = langs[0];

  el.innerHTML = `
    <section class="mod-scanner">
      <div class="sc-head">
        <div class="sc-pair">${cur.flag} ${esc(cur.currency)} <span>→</span> ${home.flag} ${esc(home.currency)}</div>
        ${langs.length > 1 ? `
        <div class="seg" role="radiogroup" aria-label="Translate to">
          ${langs.map((l) => `<button role="radio" data-lang="${esc(l)}" aria-checked="${l === target}">${esc(l)}</button>`).join("")}
        </div>` : ""}
      </div>

      <div class="sc-capture" id="sc-capture">
        <div class="sc-frame" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
        <p class="sc-lead"><b>Translate and convert in one shot.</b></p>
        <p class="sc-hint">Point your camera at a <b>menu</b>, <b>price tag</b> or <b>receipt</b>. Every item in the frame is translated, and every price is converted from ${esc(cur.currency)} to ${esc(home.currency)}.</p>
        <p class="sc-tip">Hold the phone steady, fill the frame, avoid glare.</p>
        <div class="sc-actions">
          <label class="btn btn-primary">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>
            Take photo
            <input type="file" accept="image/*" capture="environment" hidden data-pick>
          </label>
          <label class="btn">
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>
            From gallery
            <input type="file" accept="image/*" hidden data-pick>
          </label>
        </div>
      </div>

      <div id="sc-work" hidden></div>
    </section>`;

  el.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => {
    target = b.dataset.lang;
    ctx.store.set("target", target);
    el.querySelectorAll("[data-lang]").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
  }));
  el.querySelectorAll("[data-pick]").forEach((inp) => inp.addEventListener("change", () => {
    const f = inp.files && inp.files[0];
    inp.value = "";
    if (f) run(f);
  }));

  async function run(file) {
    const work = el.querySelector("#sc-work");
    const capture = el.querySelector("#sc-capture");
    capture.hidden = true;
    work.hidden = false;
    let blob, url;
    try {
      blob = await shrink(file);
      url = URL.createObjectURL(blob);
    } catch {
      return fail("This image could not be opened. Try another photo.");
    }
    work.innerHTML = `
      <div class="sc-preview"><img src="${url}" alt="Your photo"></div>
      <ol class="steps" aria-live="polite">
        <li data-s="0">Reading the text</li>
        <li data-s="1">Finding items and translating</li>
        <li data-s="2">Converting prices</li>
      </ol>
      <button class="btn btn-ghost" id="sc-cancel">Cancel</button>`;
    let step = 0;
    const mark = () => work.querySelectorAll(".steps li").forEach((li) => {
      const s = +li.dataset.s;
      li.className = s < step ? "done" : s === step ? "active" : "";
    });
    mark();
    const timers = [setTimeout(() => { step = 1; mark(); }, 9000), setTimeout(() => { step = 2; mark(); }, 30000)];
    aborter = new AbortController();
    work.querySelector("#sc-cancel").addEventListener("click", () => aborter.abort());

    const fd = new FormData();
    fd.append("image", blob, "scan.jpg");
    fd.append("current", cur.code);
    fd.append("home", home.code);
    fd.append("target_lang", target);
    try {
      const res = await fetch("/api/scanner/scan", { method: "POST", body: fd, signal: aborter.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.detail || `Error ${res.status}`);
      timers.forEach(clearTimeout);
      showResults(work, data, url);
    } catch (err) {
      timers.forEach(clearTimeout);
      if (err.name === "AbortError") return reset();
      fail(err.message || "Something went wrong.");
    } finally {
      aborter = null;
    }
  }

  function showResults(work, data, url) {
    const items = data.items || [];
    if (!items.length) {
      return fail("No items with prices were found. Try a closer photo, or a part of the menu with prices.", data);
    }
    const r = items.find((i) => i.rate);
    work.innerHTML = `
      <div class="sc-summary">
        <img src="${url}" alt="">
        <div>
          <p class="sc-count"><b>${items.length}</b> item${items.length > 1 ? "s" : ""} found${data.kind && data.kind !== "other" ? ` · ${esc(data.kind.replace("_", " "))}` : ""}</p>
          <p class="sc-rate">${r ? `1 ${esc(r.currency)} = ${fmtRate(r.rate)} ${esc(r.home_currency)}` : "Exchange rate unavailable"}</p>
          ${data.rate_source ? `<p class="sc-src">Rate: ${esc(data.rate_source)}${data.rate_updated ? `, ${esc(when(data.rate_updated))}` : ""}</p>` : ""}
        </div>
      </div>

      <ul class="items">
        ${items.map((it, i) => `
          <li class="item${it.confidence < 0.6 ? " low" : ""}">
            <label class="item-check"><input type="checkbox" data-i="${i}" ${it.confidence < 0.6 ? "" : "checked"}><span></span></label>
            <div class="item-main">
              <p class="item-name">${esc(it.translated)}</p>
              <p class="item-orig">${esc(it.original)}${it.unit ? ` · ${esc(it.unit)}` : ""}</p>
              ${it.confidence < 0.6 ? `<p class="item-warn">Check this line: the text was hard to read</p>` : ""}
            </div>
            <div class="item-price">
              <p class="item-home">${money(it.price_home, it.home_currency)}</p>
              <p class="item-local">${money(it.price, it.currency)}</p>
            </div>
          </li>`).join("")}
      </ul>

      <div class="sc-bar">
        <button class="btn btn-primary" id="sc-save">Save to History</button>
        <button class="btn" id="sc-again">Scan another</button>
      </div>

      <details class="sc-raw">
        <summary>Recognised text (${esc(data.ocr_model)})</summary>
        <pre>${esc(data.ocr_text)}</pre>
      </details>`;

    const saveBtn = work.querySelector("#sc-save");
    const refresh = () => {
      const n = work.querySelectorAll(".item-check input:checked").length;
      saveBtn.textContent = n ? `Save ${n} to History` : "Select items to save";
      saveBtn.disabled = !n;
    };
    work.querySelectorAll(".item-check input").forEach((c) => c.addEventListener("change", refresh));
    refresh();

    saveBtn.addEventListener("click", () => {
      const chosen = [...work.querySelectorAll(".item-check input:checked")].map((c) => items[+c.dataset.i]);
      const n = history.add(chosen.map((it) => ({
        country: cur.code, country_name: cur.name, flag: cur.flag,
        original: it.original, translated: it.translated, unit: it.unit,
        price: it.price, currency: it.currency,
        price_home: it.price_home, home_currency: it.home_currency, rate: it.rate,
        rate_source: data.rate_source, scanned_at: data.scanned_at, kind: data.kind,
      })));
      work.querySelector(".sc-bar").innerHTML = `
        <p class="saved">✓ Saved ${n} item${n > 1 ? "s" : ""}</p>
        <a class="btn" href="#/m/history">Open History</a>
        <button class="btn btn-primary" id="sc-again2">Scan another</button>`;
      work.querySelector("#sc-again2").addEventListener("click", reset);
    });
    work.querySelector("#sc-again").addEventListener("click", reset);
  }

  function fail(msg, data) {
    const work = el.querySelector("#sc-work");
    work.innerHTML = `
      <div class="error">${esc(msg)}</div>
      ${data && data.ocr_text ? `<details class="sc-raw"><summary>Recognised text</summary><pre>${esc(data.ocr_text)}</pre></details>` : ""}
      <div class="sc-bar"><button class="btn btn-primary" id="sc-retry">Try again</button></div>`;
    work.querySelector("#sc-retry").addEventListener("click", reset);
  }

  function reset() {
    el.querySelector("#sc-work").hidden = true;
    el.querySelector("#sc-work").innerHTML = "";
    el.querySelector("#sc-capture").hidden = false;
  }
}

export function unmount() {
  if (aborter) aborter.abort();
}

function fmtRate(r) {
  return r >= 100 ? r.toFixed(2) : r >= 1 ? r.toFixed(4) : r.toPrecision(4);
}

// Downscale to keep uploads small and OCR fast (phone photos are 4–12 MB).
async function shrink(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  const img = bmp || await new Promise((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = no;
    i.src = URL.createObjectURL(file);
  });
  const w = img.width, h = img.height;
  const k = Math.min(1, MAX_SIDE / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.88));
}
