// Browser page: starts the Scramjet v2 controller and shows proxied sites in an iframe.
(async () => {
  const $ = (s) => document.querySelector(s);
  const status = $("#status"), sub = $("#sub"), input = $("#url");
  let controller, frame, ready = false;

  function fail(msg, err) { console.error(err || msg); status.textContent = "Couldn't start the proxy"; sub.textContent = msg; }
  const timeout = (ms, msg) => new Promise((_, rej) => setTimeout(() => rej(new Error(msg)), ms));

  // Transports follow the "proxy-transports" interface: { init(), ready, request(), connect() }
  async function makeTransport() {
    const wisp = GG.wispUrl();
    if (GG.settings.transport === "epoxy") {
      try {
        const mod = await import("/epoxy/index.mjs");
        const Epoxy = mod.default || mod.EpoxyTransport;
        const t = new Epoxy({ wisp });
        await t.init();
        return t;
      } catch (e) { console.warn("Epoxy failed, falling back to libcurl:", e); }
    }
    const mod = await import("/libcurl/index.mjs");
    const Libcurl = mod.LibcurlClient || mod.default;
    const t = new Libcurl({ wisp, websocket: wisp });
    await t.init();
    return t;
  }

  // Ask the service worker why it isn't responding (see sw.js).
  function askWorker(worker) {
    return new Promise((resolve) => {
      const t = setTimeout(() => resolve(null), 1500);
      const h = (e) => {
        if (e.data && e.data.goobDiag) { clearTimeout(t); navigator.serviceWorker.removeEventListener("message", h); resolve(e.data.goobDiag); }
      };
      navigator.serviceWorker.addEventListener("message", h);
      worker.postMessage("goob:diag");
    });
  }

  async function init() {
    if (!("serviceWorker" in navigator)) throw new Error("Service workers need HTTPS (or localhost).");
    if (typeof $scramjet === "undefined" || typeof $scramjetController === "undefined")
      throw new Error("Scramjet files didn't load. Run `npm run build` and check /scramjet/scramjet.js and /controller/controller.api.js exist.");

    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const reg = await navigator.serviceWorker.ready;
    const worker = reg.active;
    const transport = await makeTransport();

    controller = new $scramjetController.Controller({ serviceworker: worker, transport });
    try {
      await Promise.race([controller.wait(), timeout(12000, "TIMEOUT")]);
    } catch (e) {
      if (e.message !== "TIMEOUT") throw e;
      const d = await askWorker(worker);
      throw new Error(d && !d.ok
        ? "The service worker couldn't load the controller: " + (d.error || "unknown error") + " (globals: " + (d.globals || []).join(", ") + ")"
        : "The service worker didn't respond. Unregister it in DevTools > Application > Service Workers, then reload.");
    }
    ready = true;
  }

  // Keep the address bar in sync after each page load in the frame.
  function syncUrl() {
    try {
      const href = frame.element.contentWindow.location.href;
      const i = href.indexOf(frame.prefix);
      let real = "";
      if (i !== -1) real = controller.config.codec.decode(href.slice(i + frame.prefix.length));
      else if (new URL(href).origin !== location.origin) real = href;   // Scramjet already shows the real address
      if (/^https?:\/\//i.test(real)) input.value = real;
    } catch {}
  }

  function go(raw) {
    const url = GG.resolveInput(raw);
    if (!url || !ready) return;
    if (!frame) {
      frame = controller.createFrame();
      frame.element.setAttribute("allow", "fullscreen; autoplay; clipboard-write");
      frame.element.addEventListener("load", syncUrl);
      $("#view").append(frame.element);
      $("#splash").hidden = true;
    }
    input.value = url;
    frame.go(url);
  }

  $("#form").addEventListener("submit", (e) => { e.preventDefault(); go(input.value); });
  $("#back").onclick = () => frame?.back();
  $("#fwd").onclick = () => frame?.forward();
  $("#reload").onclick = () => frame?.reload();
  $("#fs").onclick = () => frame?.element?.requestFullscreen?.();

  try {
    sub.textContent = "Relay: " + GG.wispUrl();
    await init();
    status.textContent = "Ready";
    sub.textContent = "Type a URL or search above. Relay: " + GG.wispUrl();
    const q = new URLSearchParams(location.search).get("q");
    if (q) go(q); else input.focus();
  } catch (err) {
    fail(String(err.message || err), err);
  }
})();
