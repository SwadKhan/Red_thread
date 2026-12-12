// Scan module: screen.
// The shell calls mount(el, ctx) when the user opens this module.
// ctx = { current, home, countries, api(path, opts), store, navigate(hash) }
//   current / home: selected country objects (or null), each with
//   { code, name, flag, currency, currency_name, language, language_name }
//   api('/ping') calls this module's backend at /api/scanner/ping
//   store: localStorage namespaced to this module (get/set/remove)

export function mount(el, ctx) {
  const c = ctx.current, h = ctx.home;
  el.innerHTML = `
    <section class="mod-scanner">
      <div class="placeholder">
        <p class="placeholder-kicker">Module in progress</p>
        <p class="placeholder-text">Point the camera at a menu, price tag or receipt: the text is read, translated and each price converted to the home currency. Each scanned item is saved to History.</p>
        <dl class="placeholder-ctx">
          <div><dt>Current</dt><dd>${c ? `${c.flag} ${c.name} · ${c.currency}` : "Not set"}</dd></div>
          <div><dt>Home</dt><dd>${h ? `${h.flag} ${h.name} · ${h.currency}` : "Not set"}</dd></div>
        </dl>
      </div>
    </section>`;
}

export function unmount() {}
