// Music tab: searches YouTube for a track/artist (via the free YouTube Data API v3) and plays
// the result through the official YouTube IFrame Player API — a real, allowed embed, not a
// downloaded/rehosted copy of the audio. See public/js/config.js for the API key.
(() => {
  const $ = (s) => document.querySelector(s);
  const fmtTime = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };

  const apiKey = () => (GG.settings.youtubeKey || (GOOB_CONFIG.youtube && GOOB_CONFIG.youtube.apiKey) || "").trim();
  const usingOwnKey = () => !!GG.settings.youtubeKey;

  let player = null;
  let queue = [];           // [{id, title, channel, thumb}, ...] up next
  let history = [];         // ids played before the current one, for "previous"
  let current = null;       // the one now playing
  let seeking = false;

  // ---------------- resume where you left off ----------------
  // Leaving the Music page (even just clicking another tab in the nav) tears down this whole
  // page, so the player can't keep playing in the background. Instead we save what was playing,
  // the exact second it was at, the queue and the volume, then restore and resume it the next
  // time this page loads.
  const STORE_KEY = "goob:musicState";
  let resumeAt = null; // { id, time } the one track we still need to seek to once the player is ready

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        track: current, time: (player && player.getCurrentTime && player.getCurrentTime()) || 0,
        queue, vol: Number($("#vol").value),
      }));
    } catch {}
  }

  function loadState() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY) || "null"); } catch { return null; }
  }

  function restoreState() {
    const s = loadState();
    if (!s || !s.track) return;
    current = s.track;
    queue = Array.isArray(s.queue) ? s.queue : [];
    resumeAt = { id: s.track.id, time: Number(s.time) || 0 };
    if (s.vol != null) $("#vol").value = s.vol;
    renderQueue();
    updateNowPlaying();
    $("#resumeHint").hidden = false;
    $("#resumeHint").textContent = "Resuming from " + fmtTime(resumeAt.time) + "…";
  }

  // ---------------- search ----------------
  async function search(q) {
    q = q.trim();
    if (!q) return;
    const key = apiKey();
    const status = $("#status");
    if (!key) { $("#noKey").hidden = false; status.textContent = ""; $("#results").replaceChildren(); return; }
    $("#noKey").hidden = true;
    status.className = "status"; status.textContent = "Searching…";
    try {
      const url = "https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoCategoryId=10&maxResults=16&q="
        + encodeURIComponent(q) + "&key=" + encodeURIComponent(key);
      const r = await fetch(url);
      const data = await r.json();
      if (!r.ok) {
        const msg = (data && data.error && data.error.message) || ("HTTP " + r.status);
        status.className = "status bad";
        status.textContent = usingOwnKey() ? "Your API key: " + msg : "Site's API key: " + msg + " — try pasting your own key with ⚙ API key.";
        $("#results").replaceChildren();
        return;
      }
      status.textContent = "";
      const items = (data.items || []).filter((it) => it.id && it.id.videoId);
      render(items);
      if (!items.length) status.textContent = "No results for “" + q + "”.";
    } catch (e) {
      status.className = "status bad";
      status.textContent = "Couldn't reach YouTube: " + (e.message || e);
    }
  }

  function render(items) {
    $("#results").replaceChildren(...items.map((it) => {
      const sn = it.snippet;
      const track = { id: it.id.videoId, title: sn.title, channel: sn.channelTitle, thumb: (sn.thumbnails.medium || sn.thumbnails.default).url };
      const art = GG.el("img", { class: "art", src: track.thumb, alt: "", loading: "lazy" });
      const card = GG.el("div", { class: "card", style: "cursor:default" },
        art,
        GG.el("div", { class: "info" }, GG.el("b", {}, track.title), GG.el("small", {}, track.channel)),
        GG.el("div", { class: "mcard-actions" },
          GG.el("button", { class: "btn small", type: "button", onclick: () => playNow(track) }, "▶ Play"),
          GG.el("button", { class: "btn ghost small", type: "button", onclick: () => addToQueue(track) }, "+ Queue")));
      return card;
    }));
  }

  // ---------------- queue + playback ----------------
  function renderQueue() {
    $("#qCount").textContent = queue.length ? String(queue.length) : "";
    const list = $("#queueList");
    if (!queue.length) { list.replaceChildren(GG.el("div", { class: "qempty" }, "Nothing queued. Add a song from search results above.")); return; }
    list.replaceChildren(...queue.map((t, i) =>
      GG.el("div", { class: "qitem", onclick: () => playFromQueue(i) },
        GG.el("img", { src: t.thumb, alt: "" }),
        GG.el("b", {}, t.title),
        GG.el("button", { class: "rm", type: "button", title: "Remove", onclick: (e) => { e.stopPropagation(); queue.splice(i, 1); renderQueue(); } }, "✕"))));
    saveState();
  }

  function addToQueue(track) {
    queue.push(track);
    renderQueue();
    if (!current) next();
  }

  function playFromQueue(i) {
    const [t] = queue.splice(i, 1);
    playNow(t);
  }

  function playNow(track) {
    if (current) history.push(current);
    current = track;
    renderQueue();
    updateNowPlaying();
    if (player && player.loadVideoById) player.loadVideoById(track.id);
  }

  function next() {
    if (!queue.length) { current = null; updateNowPlaying(); if (player && player.stopVideo) player.stopVideo(); return; }
    playNow(queue.shift());
  }

  function prev() {
    if (player && player.getCurrentTime && player.getCurrentTime() > 3) { player.seekTo(0, true); return; }
    if (!history.length) return;
    if (current) queue.unshift(current);
    current = history.pop();
    renderQueue();
    updateNowPlaying();
    if (player && player.loadVideoById) player.loadVideoById(current.id);
  }

  function updateNowPlaying() {
    $("#dock").hidden = !current;
    $("#npTitle").textContent = current ? current.title : "—";
    $("#npChannel").textContent = current ? current.channel : "";
    document.title = current ? current.title + " · Music · Goob Games" : "Music · Goob Games";
    if (!current) $("#resumeHint").hidden = true;
    saveState();
  }

  // ---------------- YouTube IFrame Player ----------------
  window.onYouTubeIframeAPIReady = () => {
    player = new YT.Player("ytplayer", {
      width: "100%", height: "100%",
      playerVars: { playsinline: 1, modestbranding: 1, rel: 0 },
      events: {
        onReady: () => {
          player.setVolume(Number($("#vol").value));
          // Resume exactly where we left off, if there is a saved spot for the track we just restored.
          if (resumeAt) { player.loadVideoById(resumeAt.id, resumeAt.time); resumeAt = null; }
        },
        onStateChange: onStateChange,
      },
    });
  };

  function onStateChange(e) {
    const playing = e.data === YT.PlayerState.PLAYING;
    $("#playBtn").textContent = playing ? "⏸" : "▶";
    if (playing) $("#resumeHint").hidden = true;
    if (e.data === YT.PlayerState.ENDED) next();
  }

  let tick = 0;
  setInterval(() => {
    if (!player || !player.getDuration || seeking) return;
    const dur = player.getDuration() || 0, cur = player.getCurrentTime() || 0;
    $("#npDur").textContent = fmtTime(dur);
    $("#npCur").textContent = fmtTime(cur);
    $("#seek").max = dur || 100;
    $("#seek").value = cur;
    // Keep the saved position fresh (every ~3s) in case the tab/browser closes without warning.
    if (current && ++tick % 6 === 0) saveState();
  }, 500);

  // The reliable moment to save: right as the page is actually going away.
  addEventListener("pagehide", saveState);
  addEventListener("visibilitychange", () => { if (document.hidden) saveState(); });

  // ---------------- controls ----------------
  $("#playBtn").onclick = () => {
    if (!player || !player.getPlayerState) return;
    const st = player.getPlayerState();
    if (st === YT.PlayerState.PLAYING) player.pauseVideo(); else player.playVideo();
  };
  $("#nextBtn").onclick = next;
  $("#prevBtn").onclick = prev;
  $("#vol").oninput = (e) => { if (player && player.setVolume) player.setVolume(Number(e.target.value)); };
  $("#seek").addEventListener("pointerdown", () => (seeking = true));
  $("#seek").addEventListener("change", (e) => { if (player && player.seekTo) player.seekTo(Number(e.target.value), true); seeking = false; });

  $("#queueBtn").onclick = () => { $("#queueDrawer").hidden = !$("#queueDrawer").hidden; };
  $("#queueClose").onclick = () => { $("#queueDrawer").hidden = true; };

  $("#expandBtn").onclick = () => { $("#ytWrap").classList.add("big"); $("#dock").classList.add("expanded"); $("#collapseBtn").hidden = false; };
  function collapse() { $("#ytWrap").classList.remove("big"); $("#dock").classList.remove("expanded"); $("#collapseBtn").hidden = true; }
  $("#collapseBtn").onclick = collapse;
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#dock").classList.contains("expanded")) collapse(); });

  // ---------------- search form + genre/mood presets ----------------
  $("#searchForm").addEventListener("submit", (e) => { e.preventDefault(); search($("#q").value); });
  const PRESETS = ["Pop hits", "Hip-Hop", "Rock classics", "Lo-fi beats", "Country", "R&B", "EDM", "2010s throwbacks"];
  $("#presets").replaceChildren(...PRESETS.map((p) =>
    GG.el("button", { class: "chip", type: "button", onclick: () => { $("#q").value = p; search(p); } }, p)));

  // ---------------- your-own-API-key panel ----------------
  function refreshKeyPanel() {
    $("#keyInput").value = GG.settings.youtubeKey || "";
    $("#keyStatus").textContent = usingOwnKey() ? "Using your own key." : "Using the site's shared key.";
    $("#keyStatus").className = "status" + (usingOwnKey() ? " ok" : "");
  }
  $("#keyBtn").onclick = () => { $("#keyPanel").hidden = !$("#keyPanel").hidden; if (!$("#keyPanel").hidden) refreshKeyPanel(); };
  $("#keySave").onclick = () => { GG.set({ youtubeKey: $("#keyInput").value.trim() }); refreshKeyPanel(); };
  $("#keyClear").onclick = () => { GG.set({ youtubeKey: "" }); refreshKeyPanel(); };

  restoreState();
  if (!current) { renderQueue(); updateNowPlaying(); }
  if (!apiKey()) $("#noKey").hidden = false;

  // Load the IFrame API script once this page needs it.
  const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api"; document.head.append(s);
})();
