// Goob Games service worker: hands proxied requests to the Scramjet controller.
// (Scramjet v2 + @mercuryworkshop/scramjet-controller)
let sjc = null;
let sjcError = "";

// The controller's worker file registers its own message/install/activate listeners
// and exposes shouldRoute() / route(). Find that object without assuming its global name.
function findController() {
  const names = Object.getOwnPropertyNames(self);
  const ordered = [...names.filter((n) => n.startsWith("$scramjet")), ...names.filter((n) => !n.startsWith("$scramjet"))];
  for (const n of ordered) {
    let v;
    try { v = self[n]; } catch { continue; }
    if (v && (typeof v === "object" || typeof v === "function") && typeof v.shouldRoute === "function" && typeof v.route === "function") return v;
  }
  return null;
}

try {
  importScripts("/controller/controller.sw.js");
  sjc = findController();
  if (!sjc) sjcError = "controller.sw.js loaded, but no shouldRoute()/route() object was found.";
} catch (e) {
  sjcError = String((e && e.message) || e);
}
if (sjcError) console.error("[goob] controller service worker failed:", sjcError);

self.addEventListener("fetch", (event) => {
  if (sjc && sjc.shouldRoute(event)) event.respondWith(sjc.route(event));
});

// The Browser page asks this when startup times out, so it can show a useful message.
self.addEventListener("message", (e) => {
  if (e.data !== "goob:diag" || !e.source) return;
  e.source.postMessage({
    goobDiag: {
      ok: !!sjc,
      error: sjcError,
      globals: Object.getOwnPropertyNames(self).filter((n) => n.startsWith("$") || n.startsWith("sj")),
    },
  });
});
