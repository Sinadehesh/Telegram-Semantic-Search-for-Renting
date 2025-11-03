
function setStatus(el, msg, cls="") {
  el.className = "status " + (cls || "");
  el.textContent = msg || "";
}
async function saveSettings(cfg) {
  await chrome.storage.local.set({ tgFinderSettings: cfg });
}
async function loadSettings() {
  const { tgFinderSettings } = await chrome.storage.local.get("tgFinderSettings");
  return tgFinderSettings || {
    provider: "groq",
    apiKey: "",
    model: "llama-3.1-8b-instant",
    baseUrl: ""
  };
}
