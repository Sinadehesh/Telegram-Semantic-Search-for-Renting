TG Finder — Semantic Telegram Search (Chrome/Edge Extension)

One-click: capture N recent Telegram Web messages → run an AI filter (Premium / Free / Local) → show a full list with highlights and a Locate button that jumps to each match inside the chat.

IMPORTANT: Free/“starter” AI models are susceptible to mistakes (hallucinations, missed matches, malformed JSON). For best results use a stable cloud model (Premium) or a well-installed local model. The extension includes retries and guardrails but model choice matters.

---

## FEATURES

• Natural language search (e.g., “single room under 500 in Milano, no deposit”).
• Distinguishes single vs shared rooms (stanza/camera singola/uso singola vs doppia/posto letto).
• Skips request posts (cerco/cerca/looking for) and keeps only offers.
• Computes effective monthly rent (base rent + explicit monthly bills; respects “spese incluse” as 0 extra).
• Converts weekly prices to monthly with × 4.345.
• City synonyms (Milano/Milan, Torino/Turin, etc.).
• Optional strict no-deposit constraint when requested.
• Conservative filtering: if unsure, exclude.

---

## UNPACKED INSTALL (CHROME OR EDGE)

1. Download this repository as a ZIP and unzip it.
2. Open Chrome or Edge and go to:
   Chrome: chrome://extensions
   Edge:   edge://extensions
3. Turn on “Developer mode” (top-right toggle).
4. Click “Load unpacked” and select the unzipped folder.
5. Pin TG Finder to your toolbar.

To update later, remove the old unpacked extension and load the new folder again.

---

## CHOOSING A PROVIDER & MODEL

Open the extension popup → click the Settings (gear) icon → choose a provider.

A) Premium (Recommended)
Provider: Groq Cloud
Suggested model: llama-3.1-8b-instant
API key: Required
How to get a Groq key:
- Create a Groq Cloud account
- Go to the API Keys page and create a key
- Copy the key into Settings → API Key
- Set Provider = Groq, Model = llama-3.1-8b-instant
- Click Test Connection, then Save

B) Free (Budget / OK Quality)
Provider: Google Gemini
Suggested model: gemini-1.5-flash
API key: Required
How to get a Gemini key:
- Create a Google AI Studio account
- Create a “Generative Language” API key
- Paste into Settings → API Key
- Set Provider = Gemini, Model = gemini-1.5-flash
- Test Connection, then Save
Warning: Free models can be flaky with JSON and may miss matches.

C) Local (Private / Zero Cloud Cost)
Provider: Ollama (runs on your machine)
Suggested model: qwen2.5:0.5b (very small) or a stronger model if your hardware allows
API key: Not required
Base URL: [http://localhost:11434](http://localhost:11434)
Setup:
- Install Ollama: [https://ollama.com](https://ollama.com)
- Pull a model, e.g.: ollama pull qwen2.5:0.5b
- In Settings set Provider = Ollama, Model = qwen2.5:0.5b, Base URL = [http://localhost:11434](http://localhost:11434)
- Test Connection, then Save

---

## HOW TO USE

1. Open Telegram Web and navigate to a chat: [https://web.telegram.org](https://web.telegram.org)
2. Click the TG Finder icon.
3. Enter “Messages to Capture” (e.g., 500).
4. Enter a Search Query, for example: “single room under 500 milano no deposit”.
5. Click Start Search.
   The extension will capture the requested number of recent messages, ask the AI to filter a sampled subset, then display a full overlay list with highlights and a “Locate” button that scrolls to each message in the chat.
6. Click Stop if you need to cancel mid-capture.

---

## WHAT THE AI IS ASKED TO DO (PROMPT SUMMARY)

The model receives:
• Your natural language request.
• A numbered sample of recent messages (text only).
• Instructions to return pure JSON with:

* "indices": [0-based array of matching items in the provided sample]
* "explanation": short reason
* "notes": optional
  Rules include:
  • Exclude requests (“cerco”, “cerca”, “looking for”). Include offers only.
  • Recognize single vs shared: stanza/camera singola/uso singola vs doppia/posto letto.
  • Compute effective monthly = rent + explicit monthly bills; “spese incluse” means 0 extra.
  • Convert weekly prices to monthly (× 4.345).
  • Honor budget ceilings (e.g., “under 500” → 500 or less).
  • Understand city synonyms (Milano/Milan, Torino/Turin).
  • Enforce “no deposit” only when explicitly stated.
  • Be conservative: if uncertain, exclude.
  The extension includes parsing fallbacks and retries to handle non-JSON or partial outputs.

---

## TROUBLESHOOTING

• “Failed to fetch”:

* Groq or Gemini: check API key validity/quotas and model name.
* Ollama: ensure the server runs at [http://localhost:11434](http://localhost:11434) and the model is pulled.
  • No matches or poor results:
* Use a stronger model (Premium), increase “Messages to Capture”, or rephrase your query.
  • “Locate” doesn’t scroll to the message:
* In the overlay, click “Pick Area” to manually select the correct scrollable chat container, then try Locate again.

---

## PRIVACY

• The extension reads messages only within your active Telegram Web tab to compute client-side filters.
• If you use cloud providers (Groq/Gemini), the sampled messages you captured are sent to that provider for analysis.
• Using Ollama keeps everything local on your machine.

---

## DEVELOPMENT NOTES

• Manifest v3; popup.html/js + options.html/js + content.js + provider.js + util.js.
• Prompt function: provider.js → buildFilterPrompt(...)
• Telegram scraping & overlay: content.js
• Settings storage: util.js
• Providers:

* Groq: OpenAI-compatible chat completions
* Gemini: v1beta generateContent
* Ollama: /api/chat with format=json

---

## KNOWN LIMITATIONS

• Telegram Web DOM changes can break selectors (multiple fallbacks included).
• Free models can output malformed JSON; extension retries but not all cases are recoverable.
• Very long messages may be truncated for token limits.
• Multilingual accuracy improves with Premium or stronger Local models.

---

## LICENSE

MIT.

---

## CREDITS

Built by Sina Dehesh
