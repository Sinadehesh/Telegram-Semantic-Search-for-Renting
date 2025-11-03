
document.addEventListener("DOMContentLoaded", async () => {
  const provider = document.getElementById("provider");
  const apiKey = document.getElementById("apiKey");
  const model = document.getElementById("model");
  const baseUrl = document.getElementById("baseUrl");
  const btnSave = document.getElementById("btnSave");
  const btnTest = document.getElementById("btnTest");
  const status = document.getElementById("status");

  const modePremium = document.getElementById("modePremium");
  const modeFree = document.getElementById("modeFree");
  const modeLocal = document.getElementById("modeLocal");
  const modes = [modePremium, modeFree, modeLocal];

  const cfg = await loadSettings();
  provider.value = cfg.provider || "groq";
  apiKey.value = cfg.apiKey || "";
  model.value = cfg.model || (cfg.provider === "gemini" ? "gemini-1.5-pro" : cfg.provider === "groq" ? "llama-3.1-8b-instant" : "qwen2.5:0.5b");
  baseUrl.value = cfg.baseUrl || (cfg.provider === "ollama" ? "http://localhost:11434" : "");

  function updateBaseUrlState() {
    const p = provider.value;
    const isOllama = p === "ollama";
    baseUrl.disabled = !isOllama;
    baseUrl.placeholder = isOllama ? "http://localhost:11434" : "(not used for this provider)";
  }
  provider.addEventListener("change", updateBaseUrlState);
  updateBaseUrlState();

  function setMode(active) {
    modes.forEach(m => m.classList.remove("active"));
    active.classList.add("active");
  }

  modePremium.addEventListener("click", async () => {
    setMode(modePremium);
    provider.value = "gemini";
    model.value = "gemini-1.5-pro";
    await saveSettings({ provider: "gemini", model: "gemini-1.5-pro", apiKey: apiKey.value, baseUrl: baseUrl.value });
  });
  modeFree.addEventListener("click", async () => {
    setMode(modeFree);
    provider.value = "groq";
    model.value = "llama-3.1-8b-instant";
    await saveSettings({ provider: "groq", model: "llama-3.1-8b-instant", apiKey: apiKey.value, baseUrl: baseUrl.value });
  });
  modeLocal.addEventListener("click", async () => {
    setMode(modeLocal);
    provider.value = "ollama";
    model.value = "qwen2.5:0.5b";
    baseUrl.value = baseUrl.value || "http://localhost:11434";
    await saveSettings({ provider: "ollama", model: "qwen2.5:0.5b", apiKey: apiKey.value, baseUrl: baseUrl.value });
  });

  if (cfg.provider === "gemini") setMode(modePremium);
  else if (cfg.provider === "ollama") setMode(modeLocal);
  else setMode(modeFree);

  btnSave.addEventListener("click", async () => {
    const newCfg = { provider: provider.value, apiKey: apiKey.value, model: model.value, baseUrl: baseUrl.value };
    await saveSettings(newCfg);
    setStatus(status, "Settings saved successfully!", "ok");
  });

  btnTest.addEventListener("click", async () => {
    try {
      const newCfg = { provider: provider.value, apiKey: apiKey.value, model: model.value, baseUrl: baseUrl.value };
      await saveSettings(newCfg);
      setStatus(status, "Testing connection...");
      const reply = await callProvider(newCfg, "Reply with the word OK only.", "You are a helpful assistant.");
      if ((reply || "").toLowerCase().includes("ok")) setStatus(status, "Connection successful! ✅", "ok");
      else setStatus(status, "Connected, but unexpected reply: " + reply.slice(0,120), "warn");
    } catch (e) {
      setStatus(status, "Connection failed: " + e.message, "warn");
    }
  });
});
