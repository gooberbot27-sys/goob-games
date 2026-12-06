// ===== The ONE file you edit for site-wide settings =====
window.GOOB_CONFIG = {
  siteName: "Goob Games",
  wispServers: {
    // After you host /wisp-server somewhere, put its address here, e.g. "wss://goob-wisp.onrender.com/wisp/"
    // Leave "" until then: the option shows as "not set up" and falls back to Anura.
    anura: { label: "Anura",      url: "wss://anura.pro/wisp/" }
  },
  youtube: {
    // A free key from console.cloud.google.com → create project → enable "YouTube Data API v3" →
    // Credentials → Create API key. Free tier: 10,000 units/day, a search costs 100 units.
    // That quota is shared by every visitor, so each person can also paste in their own key
    // on the Music page (saved only in their own browser) instead of using this one.
    apiKey: "AIzaSyC3S8V6w764uFOZmLv7vAyD-wTXNyefiUw"
  },
  searchEngines: {
    "DuckDuckGo": "https://duckduckgo.com/?q=%s",
    "Google":     "https://www.google.com/search?q=%s",
    "Bing":       "https://www.bing.com/search?q=%s",
    "Brave":      "https://search.brave.com/search?q=%s"
  }
};