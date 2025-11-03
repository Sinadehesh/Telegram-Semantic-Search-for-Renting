
(function() {
  const state = {
    running: false,
    target: 0,
    results: [],
    seen: new Set(),
    container: null,
    observer: null,
    timer: null,
    overlay: null,
    matches: [],
    lastQuery: "",
    locating: null
  };

  function autoDetectContainer() {
    const sels = [
      '[data-e2e="chat-messages"]',
      '[data-e2e^="chat"] [data-e2e*="messages"]',
      'div[role="main"] div[aria-label*="message"]',
      'section div[class*="messages"]',
      'div[class*="scroll"] div[class*="messages"]'
    ];
    for (const s of sels) {
      const el = document.querySelector(s);
      if (el && el.scrollHeight > el.clientHeight + 50) return el;
    }
    const candidates = Array.from(document.querySelectorAll('div,section')).filter(el => el.scrollHeight - el.clientHeight > 200);
    candidates.sort((a,b) => (b.scrollHeight - b.clientHeight) - (a.scrollHeight - a.clientHeight));
    return candidates[0] || null;
  }

  function closestScrollable(el) {
    let cur = el;
    while (cur && cur !== document.body) {
      if (cur.scrollHeight - cur.clientHeight > 50) return cur;
      cur = cur.parentElement;
    }
    return null;
  }

  function ensureOverlay() {
    if (state.overlay) return;
    const box = document.createElement("div");
    box.id = "tgFinderOverlay";
    Object.assign(box.style, {
      position: "fixed",
      right: "20px",
      bottom: "20px",
      zIndex: 999999,
      background: "linear-gradient(135deg, rgba(102, 126, 234, 0.98) 0%, rgba(118, 75, 162, 0.98) 100%)",
      color: "#fff",
      padding: "20px",
      borderRadius: "20px",
      fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
      boxShadow: "0 10px 40px rgba(0, 0, 0, 0.3), 0 0 1px rgba(255, 255, 255, 0.1) inset",
      width: "440px",
      lineHeight: "1.5",
      maxHeight: "75vh",
      overflow: "auto",
      backdropFilter: "blur(10px)"
    });
    box.innerHTML = `
      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; margin-bottom: 16px;">
        <div style="font-weight:700; font-size: 18px; letter-spacing: -0.3px;">🔍 TG Finder</div>
        <div id="tgfStatus" style="font-size:13px; opacity:.9; background: rgba(255,255,255,0.2); padding: 4px 10px; border-radius: 12px;">Idle</div>
      </div>
      <div style="margin-bottom:16px; display:flex; gap:8px;">
        <button id="tgfPause" style="flex:1; padding:10px 14px; border: 2px solid rgba(255,255,255,0.3); background: rgba(255,255,255,0.15); color: #fff; border-radius: 12px; font-weight: 600; cursor: pointer; transition: all 0.2s; font-size: 14px;">Pause</button>
        <button id="tgfPick" style="flex:1; padding:10px 14px; border: 2px solid rgba(255,255,255,0.3); background: rgba(255,255,255,0.15); color: #fff; border-radius: 12px; font-weight: 600; cursor: pointer; transition: all 0.2s; font-size: 14px;">Pick Area</button>
        <button id="tgfClose" style="padding:10px 14px; border: 2px solid rgba(255,255,255,0.3); background: rgba(255,255,255,0.15); color: #fff; border-radius: 12px; font-weight: 700; cursor: pointer; transition: all 0.2s; font-size: 18px; line-height: 1;">×</button>
      </div>
      <div id="tgfMatches" style="margin-top:16px;"></div>
    `;
    document.body.appendChild(box);
    state.overlay = box;
    const buttons = box.querySelectorAll('button');
    buttons.forEach(btn => {
      btn.addEventListener('mouseenter', () => { btn.style.background = 'rgba(255,255,255,0.25)'; btn.style.transform = 'translateY(-1px)'; });
      btn.addEventListener('mouseleave', () => { btn.style.background = 'rgba(255,255,255,0.15)'; btn.style.transform = 'translateY(0)'; });
    });
    box.querySelector("#tgfClose").onclick = () => { stopCapture(); box.remove(); state.overlay = null; };
    box.querySelector("#tgfPause").onclick = () => { if (state.running) pauseCapture(); else resumeCapture(); };
    box.querySelector("#tgfPick").onclick = () => startPickMode();
    updateOverlay();
  }

  function updateOverlay() {
    if (!state.overlay) return;
    const s = state.overlay.querySelector("#tgfStatus");
    const loc = state.locating ? ` | locating… tries=${state.locating.tries}` : "";
    s.textContent = state.running
      ? `Capturing… ${state.results.length}/${state.target}${loc}`
      : `Idle • ${state.results.length}/${state.target} • ${state.matches.length} matches${loc}`;
    const pauseBtn = state.overlay.querySelector("#tgfPause");
    pauseBtn.textContent = state.running ? "Pause" : "Resume";
  }

  function startPickMode() {
    ensureOverlay();
    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = "crosshair";
    const onClick = (e) => {
      e.preventDefault(); e.stopPropagation();
      document.removeEventListener("click", onClick, true);
      document.body.style.cursor = prevCursor;
      const cand = closestScrollable(e.target);
      if (cand) {
        state.container = cand;
        flashEl(cand);
        if (state.running) { setupObserver(); }
        updateOverlay();
      } else {
        alert("Could not find a scrollable parent there. Try clicking inside the messages list.");
      }
    };
    document.addEventListener("click", onClick, true);
  }

  function flashEl(el) {
    const old = el.style.outline;
    el.style.outline = "3px solid #667eea";
    setTimeout(() => { el.style.outline = old; }, 1200);
  }

  function getMessageNodes() {
    if (!state.container) return [];
    const sels = [
      '[data-e2e^="message"]',
      '[data-e2e="message"]',
      '[class*="message"][role="article"]',
      '[class*="bubble"]',
      '[class*="Message"]',
      'div[aria-label*="Message"]'
    ];
    const nodes = new Set();
    for (const s of sels) {
      state.container.querySelectorAll(s).forEach(n => nodes.add(n));
    }
    return Array.from(nodes);
  }

  function extractFromNode(n) {
    let text = "";
    const preferred = n.querySelector('[data-e2e="message-text"], [dir="auto"], [class*="text"], span, p');
    if (preferred) text = (preferred.innerText || "").trim();
    if (!text) text = n.innerText ? n.innerText.trim() : "";
    if (text.length > 6000) text = text.slice(0, 6000);
    let date = "";
    const t = n.querySelector("time");
    if (t) date = t.getAttribute("datetime") || t.getAttribute("title") || (t.textContent || "").trim();
    return { text, date, node: n };
  }

  function keyOf(text, date) {
    let h = 0;
    for (let i=0;i<text.length;i++){ h = ((h<<5)-h + text.charCodeAt(i))|0; }
    return (date || "") + "|" + h;
  }

  function collect() {
    const nodes = getMessageNodes();
    let added = 0;
    for (const n of nodes) {
      const { text, date } = extractFromNode(n);
      if (!text) continue;
      const key = keyOf(text.slice(0, 500), date || "");
      if (!state.seen.has(key)) {
        state.seen.add(key);
        state.results.push({ text, date });
        added++;
      }
    }
    return added;
  }

  function setupObserver() {
    if (!state.container) return;
    if (state.observer) state.observer.disconnect();
    state.observer = new MutationObserver(() => {
      collect();
      updateOverlay();
      if (state.results.length >= state.target) finishCapture();
      if (state.locating) tryLocateTick();
    });
    state.observer.observe(state.container, { childList: true, subtree: true });
  }

  function scrollUpOnce() {
    if (!state.container) return;
    state.container.scrollTop = 0;
  }

  function scrollLoop() {
    if (state.timer) clearInterval(state.timer);
    state.timer = setInterval(() => {
      if (!state.running || !state.container) return;
      scrollUpOnce();
      if (state.results.length >= state.target) finishCapture();
      if (state.locating) tryLocateTick();
    }, 850);
  }

  function startCapture(n) {
    ensureOverlay();
    state.running = true;
    state.target = n;
    state.matches = [];
    state.lastQuery = state.lastQuery || "";
    state.results = [];
    state.seen = new Set();
    state.container = autoDetectContainer();
    collect();
    updateOverlay();
    if (!state.container) {
      startPickMode();
    } else {
      setupObserver();
      scrollLoop();
    }
  }

  function pauseCapture() {
    state.running = false;
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
    updateOverlay();
  }

  function resumeCapture() {
    state.running = true;
    setupObserver();
    scrollLoop();
    updateOverlay();
  }

  function stopCapture() {
    state.running = false;
    if (state.timer) { clearInterval(state.timer); state.timer = null; }
    if (state.observer) { state.observer.disconnect(); state.observer = null; }
    updateOverlay();
  }

  function finishCapture() {
    stopCapture();
    if (state.overlay) {
      const s = state.overlay.querySelector("#tgfStatus");
      if (s) s.textContent = `Done • ${state.results.length}/${state.target} collected`;
    }
  }

  const CITY_WORDS = ["milano","milan","pavia","torino","turin"];
  const NODEP_WORDS = ["senza cauzione","senza caparra","no deposit","zero deposit"];
  function escapeReg(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\\\$&"); }

  function highlightText(text, query) {
    let t = text || "";
    const q = (query || "").toLowerCase();
    const patterns = [];
    const nums = [...q.matchAll(/\b(\d{2,5})\b/g)].map(m => m[1]);
    nums.forEach(n => patterns.push(new RegExp(`\\b${escapeReg(n)}\\b`, "gi")));
    CITY_WORDS.forEach(w => { if (q.includes(w)) patterns.push(new RegExp(`\\b${escapeReg(w)}\\b`, "gi")); });
    NODEP_WORDS.forEach(w => { if (q.includes(w)) patterns.push(new RegExp(escapeReg(w), "gi")); });

    let html = t;
    patterns.forEach(rx => {
      html = html.replace(rx, (m) => `<mark style="background:#ffd700; color:#000; padding:1px 4px; border-radius:3px; font-weight:600;">${m}</mark>`);
    });
    return html;
  }

  function getMessageNodesForLocate() { return getMessageNodes(); }

  function findNodeBySnippet(snippet) {
    if (!snippet) return null;
    const want = snippet.toLowerCase().slice(0, 120);
    const nodes = getMessageNodesForLocate();
    for (const n of nodes) {
      const { text } = extractFromNode(n);
      if (!text) continue;
      if (text.toLowerCase().includes(want)) return n;
    }
    return null;
  }

  function highlightNode(n) {
    if (!n) return;
    n.scrollIntoView({ behavior: "smooth", block: "center" });
    const old = n.style.outline;
    n.style.outline = "2px solid #46c0ff";
    setTimeout(()=> n.style.outline = old, 2000);
  }

  function tryLocateTick() {
    if (!state.locating) return;
    const { snippet } = state.locating;
    const node = findNodeBySnippet(snippet);
    if (node) {
      state.locating = null;
      highlightNode(node);
      updateOverlay();
      return;
    }
    state.locating.tries += 1;
    if (state.locating.tries > 120) {
      const s = state.overlay?.querySelector("#tgfStatus");
      if (s) s.textContent += " | locate: not found (try Pick Area or scroll manually)";
      state.locating = null;
      return;
    }
    if (state.container) state.container.scrollTop = 0;
    updateOverlay();
  }

  function locateBySnippet(snippet) {
    ensureOverlay();
    if (!state.container) { startPickMode(); return; }
    const n = findNodeBySnippet(snippet);
    if (n) { highlightNode(n); return; }
    state.locating = { snippet, tries: 0 };
    if (!state.running) {
      setupObserver();
      if (state.timer) clearInterval(state.timer);
      state.timer = setInterval(() => {
        if (!state.locating) { clearInterval(state.timer); state.timer = null; return; }
        tryLocateTick();
      }, 800);
    }
    tryLocateTick();
  }

  function renderMatchesOverlayFull() {
    ensureOverlay();
    const box = state.overlay.querySelector("#tgfMatches");
    if (!box) return;
    box.innerHTML = "";
    if (!state.matches.length) {
      box.innerHTML = `<div style="opacity:.85; text-align: center; padding: 20px; font-size: 14px;">No matches found yet</div>`;
      return;
    }

    const hdr = document.createElement("div");
    hdr.style.cssText = "display:flex; align-items:center; justify-content:space-between; margin-bottom:12px; padding-bottom: 12px; border-bottom: 2px solid rgba(255,255,255,0.2);";
    const count = document.createElement("div");
    count.style.cssText = "font-weight: 700; font-size: 16px;";
    count.textContent = `${state.matches.length} ${state.matches.length === 1 ? 'Match' : 'Matches'} Found`;
    const help = document.createElement("div");
    help.style.cssText = "font-size:12px; opacity:.85;";
    help.textContent = "Click Locate to find";
    hdr.appendChild(count); hdr.appendChild(help);
    box.appendChild(hdr);

    state.matches.forEach((m, i) => {
      const item = document.createElement("div");
      item.style.cssText = "padding:14px 0; border-top:" + (i ? "1px solid rgba(255,255,255,.15)" : "none");

      const full = document.createElement("div");
      full.style.cssText = "white-space:pre-wrap; word-break:break-word; line-height: 1.5; font-size: 14px;";
      full.innerHTML = highlightText(m.text || "", state.lastQuery);

      const actions = document.createElement("div");
      actions.style.cssText = "margin-top:10px; display:flex; gap:8px; flex-wrap:wrap;";

      const btnLocate = document.createElement("button");
      btnLocate.textContent = "📍 Locate";
      btnLocate.style.cssText = "padding:8px 12px; border:2px solid rgba(255,255,255,0.3); background:rgba(255,255,255,0.2); color:#fff; border-radius:8px; font-weight:600; cursor:pointer; transition:all 0.2s; font-size:13px;";
      btnLocate.onmouseenter = () => { btnLocate.style.background = "rgba(255,255,255,0.3)"; btnLocate.style.transform = "translateY(-1px)"; };
      btnLocate.onmouseleave = () => { btnLocate.style.background = "rgba(255,255,255,0.2)"; btnLocate.style.transform = "translateY(0)"; };
      btnLocate.onclick = () => locateBySnippet((m.text || "").slice(0, 160));

      const btnCopy = document.createElement("button");
      btnCopy.textContent = "📋 Copy";
      btnCopy.style.cssText = "padding:8px 12px; border:2px solid rgba(255,255,255,0.3); background:rgba(255,255,255,0.2); color:#fff; border-radius:8px; font-weight:600; cursor:pointer; transition:all 0.2s; font-size:13px;";
      btnCopy.onmouseenter = () => { btnCopy.style.background = "rgba(255,255,255,0.3)"; btnCopy.style.transform = "translateY(-1px)"; };
      btnCopy.onmouseleave = () => { btnCopy.style.background = "rgba(255,255,255,0.2)"; btnCopy.style.transform = "translateY(0)"; };
      btnCopy.onclick = async () => { 
        try { 
          await navigator.clipboard.writeText(m.text || ""); 
          btnCopy.textContent = "✓ Copied!"; 
          setTimeout(()=>btnCopy.textContent="📋 Copy", 1500);
        } catch(e){} 
      };

      const btnCollapse = document.createElement("button");
      btnCollapse.textContent = "▼ Collapse";
      btnCollapse.style.cssText = "padding:8px 12px; border:2px solid rgba(255,255,255,0.3); background:rgba(255,255,255,0.2); color:#fff; border-radius:8px; font-weight:600; cursor:pointer; transition:all 0.2s; font-size:13px;";
      btnCollapse.onmouseenter = () => { btnCollapse.style.background = "rgba(255,255,255,0.3)"; btnCollapse.style.transform = "translateY(-1px)"; };
      btnCollapse.onmouseleave = () => { btnCollapse.style.background = "rgba(255,255,255,0.2)"; btnCollapse.style.transform = "translateY(0)"; };
      let collapsed = false;
      btnCollapse.onclick = () => {
        collapsed = !collapsed;
        full.style.maxHeight = collapsed ? "80px" : "";
        full.style.overflow = collapsed ? "hidden" : "";
        btnCollapse.textContent = collapsed ? "▲ Expand" : "▼ Collapse";
      };

      actions.appendChild(btnLocate);
      actions.appendChild(btnCopy);
      actions.appendChild(btnCollapse);

      item.appendChild(full);
      item.appendChild(actions);
      box.appendChild(item);
    });
    updateOverlay();
  }

  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg.action === "ping") {
      sendResponse({ ok: true });
    } else if (msg.action === "start_capture") {
      startCapture(msg.count || 100);
      sendResponse({ ok: true });
    } else if (msg.action === "stop_capture") {
      stopCapture();
      sendResponse({ ok: true });
    } else if (msg.action === "get_status") {
      sendResponse({ running: state.running, count: state.results.length, target: state.target });
    } else if (msg.action === "get_results") {
      sendResponse({ results: state.results });
    } else if (msg.action === "set_query") {
      state.lastQuery = msg.text || "";
      sendResponse({ ok: true });
    } else if (msg.action === "set_matches") {
      state.matches = msg.matches || [];
      sendResponse({ ok: true });
    } else if (msg.action === "render_matches_full") {
      renderMatchesOverlayFull();
      sendResponse({ ok: true });
    }
    return true;
  });
})();
