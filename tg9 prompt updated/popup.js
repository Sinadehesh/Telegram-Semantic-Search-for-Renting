
document.addEventListener("DOMContentLoaded", () => {
  const count = document.getElementById("count");
  const nl = document.getElementById("nl");
  const btnStart = document.getElementById("btnStart");
  const btnStop = document.getElementById("btnStop");
  const lnkOptions = document.getElementById("lnkOptions");

  lnkOptions.addEventListener("click", () => chrome.runtime.openOptionsPage());

  async function getActiveTelegramTab() {
    const tabs = await chrome.tabs.query({active: true, currentWindow: true});
    const tab = tabs && tabs[0];
    if (!tab || !tab.id) throw new Error("No active tab.");
    if (!tab.url || !tab.url.startsWith("https://web.telegram.org/")) {
      const go = confirm("This tab is not Telegram Web.\nOpen web.telegram.org now?");
      if (go) await chrome.tabs.create({url: "https://web.telegram.org/"});
      throw new Error("Not on Telegram Web.");
    }
    return tab;
  }

  async function ensureContent(tabId) {
    try {
      await chrome.tabs.sendMessage(tabId, {action: "ping"});
      return true;
    } catch (e) {
      await chrome.scripting.executeScript({ target: { tabId }, files: ["content.js"] });
      await new Promise(r => setTimeout(r, 250));
      await chrome.tabs.sendMessage(tabId, {action: "ping"});
      return true;
    }
  }

  async function sendToContent(tabId, msg) {
    await ensureContent(tabId);
    return await chrome.tabs.sendMessage(tabId, msg);
  }

  async function waitForCapture(tabId, target, timeoutMs=60000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const s = await sendToContent(tabId, { action: "get_status" });
      if (s.count >= target) return s;
      await new Promise(r => setTimeout(r, 650));
    }
    return await sendToContent(tabId, { action: "get_status" });
  }

  function parseIndicesFromReply(reply, maxLen) {
    if (!reply) return null;
    let m = reply.match(/\{[\s\S]*\}/);
    if (m) { try { const obj = JSON.parse(m[0]); if (obj && Array.isArray(obj.indices)) return obj.indices.filter(n => Number.isInteger(n)&&n>=0&&n<maxLen); } catch{} }
    m = reply.match(/\[\s*\d+(?:\s*,\s*\d+)*\s*\]/);
    if (m) { try { const arr = JSON.parse(m[0]); if (Array.isArray(arr)) return arr.filter(n => Number.isInteger(n)&&n>=0&&n<maxLen); } catch{} }
    m = reply.match(/indices?\s*[:\-]\s*([\d,\s]+)/i);
    if (m) { const nums = (m[1]||"").split(",").map(s=>parseInt(s.trim(),10)).filter(n=>Number.isInteger(n)&&n>=0&&n<maxLen); if (nums.length) return nums; }
    const all = [...reply.matchAll(/\b(\d{1,3})\b/g)].map(x=>parseInt(x[1],10)).filter(n=>n>=0&&n<maxLen);
    const uniq = Array.from(new Set(all));
    return uniq.length ? uniq : null;
  }

  async function aiFilterWithRetries(cfg, q, sample, attempts=3) {
    const prompt = buildFilterPrompt(q, sample);
    let reply = "";
    let indices = null;

    for (let i=0;i<attempts;i++) {
      try {
        reply = await callProvider(cfg, prompt, "");
        indices = parseIndicesFromReply(reply, sample.length);
        if (indices && indices.length) return indices;
      } catch (e) {
        if (i === attempts-1) throw e;
      }
      try {
        const repair = `Your previous output was not valid JSON with an "indices" array. Re-emit ONLY the JSON object now.\n\nPrevious:\n${reply.slice(0,1200)}`;
        const r2 = await callProvider(cfg, repair, "");
        indices = parseIndicesFromReply(r2, sample.length);
        if (indices && indices.length) return indices;
      } catch {}
      try {
        const minimal = `From the same task, reply with ONLY a JSON array of indices like [0,2,5]. No words.`;
        const r3 = await callProvider(cfg, minimal, "");
        indices = parseIndicesFromReply(r3, sample.length);
        if (indices && indices.length) return indices;
      } catch {}
      await new Promise(r=>setTimeout(r, 400 * (i+1)));
    }
    return [];
  }

  btnStart.addEventListener("click", async () => {
    try {
      const tab = await getActiveTelegramTab();
      const n = Math.max(1, parseInt(count.value || "0", 10));
      const q = (nl.value || "").trim();
      if (!q) throw new Error("Type your search first.");
      await sendToContent(tab.id, { action: "set_query", text: q });
      await sendToContent(tab.id, { action: "start_capture", count: n });

      await waitForCapture(tab.id, n);

      const data = await sendToContent(tab.id, { action: "get_results" });
      if (!data.results || !data.results.length) throw new Error("No messages captured.");
      const sample = data.results.slice(0, 60);
      const cfg = await loadSettings();
      const indices = await aiFilterWithRetries(cfg, q, sample, 3);
      const matches = indices.map(i => sample[i]).filter(Boolean);

      await sendToContent(tab.id, { action: "set_matches", matches });
      await sendToContent(tab.id, { action: "render_matches_full" });

      window.close();
    } catch (e) {
      alert(e.message || String(e));
    }
  });

  btnStop.addEventListener("click", async () => {
    try {
      const tab = await getActiveTelegramTab();
      await sendToContent(tab.id, { action: "stop_capture" });
    } catch (e) {
      alert(e.message || String(e));
    }
  });
});
