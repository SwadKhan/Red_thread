// History module: everything saved from Scan, on this device only.
import { history } from "/static/js/history-store.js";
import { esc, money, when } from "/static/js/ui.js";

let onChange = null;
let insights = null;   // the Insights module, mounted inside the Insights tab

export function mount(root, ctx) {
  let tab = ctx.store.get("tab", "list");
  root.innerHTML = `
    <div class="mod-history">
      <div class="seg hs-tabs" role="tablist" aria-label="History view">
        <button role="tab" data-tab="list" aria-selected="${tab === "list"}">Purchases</button>
        <button role="tab" data-tab="insights" aria-selected="${tab === "insights"}">Insights</button>
      </div>
    </div>
    <div id="hs-pane"></div>`;
  root.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
    if (b.dataset.tab === tab) return;
    tab = b.dataset.tab;
    ctx.store.set("tab", tab);
    root.querySelectorAll("[data-tab]").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    show();
  }));

  const show = async () => {
    stopPane();
    const pane = document.createElement("div");
    root.querySelector("#hs-pane").replaceWith(pane);
    pane.id = "hs-pane";
    if (tab === "insights") {
      ensureCss("insights");
      try {
        const mod = await import("/modules/insights/module.js");
        if (!pane.isConnected) return;
        await mod.mount(pane, ctx);
        insights = mod;
      } catch (err) {
        console.error("[history > insights]", err);
        pane.innerHTML = `<div class="error">Insights could not be loaded. Please try again.</div>`;
      }
    } else {
      showList(pane, ctx);
    }
  };
  show();
}

function stopPane() {
  if (onChange) window.removeEventListener("rt:history", onChange);
  onChange = null;
  if (insights) { try { insights.unmount?.(); } catch (e) { console.error(e); } }
  insights = null;
}

function ensureCss(id) {
  if (document.getElementById(`css-${id}`)) return;
  const link = document.createElement("link");
  link.id = `css-${id}`;
  link.rel = "stylesheet";
  link.href = `/modules/${id}/module.css`;
  document.head.appendChild(link);
}

function showList(el, ctx) {
  let filter = ctx.store.get("filter", "all");

  const render = () => {
    const all = history.all();
    const countries = [...new Map(all.map((e) => [e.country, { code: e.country, flag: e.flag, name: e.country_name }])).values()];
    if (filter !== "all" && !countries.some((c) => c.code === filter)) filter = "all";
    const list = filter === "all" ? all : all.filter((e) => e.country === filter);

    if (!all.length) {
      el.innerHTML = `
        <section class="mod-history">
          <div class="notice">
            <p><b>Nothing saved yet.</b></p>
            <p>Scan a menu, price tag or receipt and save the items you want to remember.</p>
            <a class="btn btn-primary" href="#/m/scanner">Open Scan</a>
          </div>
        </section>`;
      return;
    }

    el.innerHTML = `
      <section class="mod-history">
        ${countries.length > 1 ? `
        <div class="chips" role="tablist">
          <button role="tab" data-f="all" aria-selected="${filter === "all"}">All · ${all.length}</button>
          ${countries.map((c) => `<button role="tab" data-f="${esc(c.code)}" aria-selected="${filter === c.code}">${c.flag} ${esc(c.name)}</button>`).join("")}
        </div>` : ""}

        <p class="muted hs-note">${list.length} item${list.length === 1 ? "" : "s"} · converted at the exchange rate on the day of the scan · stored only on this device</p>

        <ul class="hs-list">
          ${list.map((e) => `
            <li class="hs-item">
              <div class="hs-main">
                <p class="hs-name">${esc(e.translated)}</p>
                <p class="hs-orig">${esc(e.original)}${e.unit ? ` · ${esc(e.unit)}` : ""}</p>
                <p class="hs-meta">${e.flag || ""} ${esc(e.country_name || e.country)} · ${esc(when(e.scanned_at))}</p>
              </div>
              <div class="hs-price">
                <p class="hs-local">${money(e.price, e.currency)}</p>
                <p class="hs-home">${money(e.price_home, e.home_currency)}</p>
              </div>
              <button class="hs-del" data-del="${esc(e.id)}" aria-label="Delete ${esc(e.translated)}">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
              </button>
            </li>`).join("")}
        </ul>

        <div class="hs-actions">
          <button class="btn" id="hs-csv">Export CSV</button>
          <button class="btn btn-ghost hs-clear" id="hs-clear">Clear all</button>
        </div>
      </section>`;

    el.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => {
      filter = b.dataset.f;
      ctx.store.set("filter", filter);
      render();
    }));
    el.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => history.remove(b.dataset.del)));
    el.querySelector("#hs-csv").addEventListener("click", () => exportCsv(list));
    const clear = el.querySelector("#hs-clear");
    clear.addEventListener("click", () => {
      if (clear.dataset.armed) { history.clear(); return; }
      clear.dataset.armed = "1";
      clear.textContent = "Tap again to delete everything";
      setTimeout(() => { if (clear.isConnected) { delete clear.dataset.armed; clear.textContent = "Clear all"; } }, 4000);
    });
  };

  onChange = render;
  window.addEventListener("rt:history", onChange);
  render();
}

export function unmount() {
  stopPane();
}

function exportCsv(list) {
  const cols = ["scanned_at", "country", "translated", "original", "unit", "price", "currency", "price_home", "home_currency", "rate", "rate_source"];
  const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = [cols.join(","), ...list.map((e) => cols.map((c) => cell(e[c])).join(","))].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  a.download = `red-thread-history-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
