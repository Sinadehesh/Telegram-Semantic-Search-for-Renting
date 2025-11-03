
async function callProvider({ provider, apiKey, model, baseUrl }, prompt, system = "") {
  if (provider === "ollama") {
    const url = (baseUrl || "http://localhost:11434").replace(/\/+$/,"") + "/api/chat";
    const body = {
      model: model || "qwen2.5:0.5b",
      format: "json",
      messages: [
        ...(system ? [{ role: "system", content: system }] : []),
        { role: "user", content: prompt }
      ],
      stream: false
    };
    const res = await fetch(url, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(body) });
    if (!res.ok) throw new Error("Ollama error " + res.status);
    const data = await res.json();
    return data?.message?.content || "";
  }
  if (provider === "groq") {
    const url = "https://api.groq.com/openai/v1/chat/completions";
    const body = {
      model: model || "llama-3.1-8b-instant",
      messages: [
        ...(system ? [{ role: "system", content: system }] : []),
        { role: "user", content: prompt + "\n\nReturn ONLY a JSON object as specified. Do not add any commentary or code fences." }
      ],
      temperature: 0,
      top_p: 0,
      max_tokens: 256,
      stream: false
    };
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type":"application/json","Authorization":"Bearer " + (apiKey || "") },
      body: JSON.stringify(body)
    });
    if (!res.ok) throw new Error("Groq error " + res.status);
    const data = await res.json();
    return data?.choices?.[0]?.message?.content || "";
  }
  if (provider === "gemini") {
    const key = apiKey || "";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model || "gemini-1.5-pro")}:generateContent?key=${encodeURIComponent(key)}`;
    const body = { contents: [{ role: "user", parts: [{ text: (system ? system + "\n\n" : "") + prompt }] }] };
    const res = await fetch(url, { method: "POST", headers: {"Content-Type":"application/json"}, body: JSON.stringify(body) });
    if (!res.ok) throw new Error("Gemini error " + res.status);
    const data = await res.json();
    return data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  }
  throw new Error("Unknown provider: " + provider);
}

function buildFilterPrompt(nlQuery, messagesSample) {
  const header = `You are a precise classifier for Telegram rental posts. 
Your job: from the list of messages, select ONLY the posts that MATCH the user's intent.

USER INTENT (natural language):
"${nlQuery}"

OUTPUT FORMAT (STRICT):
Return ONLY a single JSON object (no code fences, no prose) like:
{
  "indices": [0, 5, 7],
  "explanation": "Short reason of what matched (room type/city/price).",
  "notes": "Key assumptions or edge cases."
}

SELECTION RULES (APPLY ALL):
1) Offer vs. Request:
   - EXCLUDE if the message is a **request/looking for** post (IT: "cerco", "cerca", "sto cercando"; EN: "looking for", "seeking", "LF", "ISO").
   - INCLUDE only **offer** posts (annunci di offerta: "affitto", "si affitta", "disponibile", "libera", "posto disponibile").

2) Room Type Understanding (multilingual):
   - **Single room** synonyms: "stanza singola", "camera singola", "uso singola", "single room", "private room".
   - **Shared room** synonyms: "stanza doppia", "posto letto", "letto in doppia", "shared room", "bed in shared".
   - If user asks **single**, EXCLUDE shared options ("doppia", "posto letto"), UNLESS it says **"uso singola"** (doppia rented for single use → treat as single).
   - If user asks **shared**, EXCLUDE single-only offers.

3) Price ceiling & simple bill math (EUR):
   - Extract the **monthly** rent. If only weekly price appears, multiply by ~4.345 to estimate monthly.
   - Compute **effective monthly** = base rent + explicitly stated monthly bills (IT: "spese/utenze" + number; EN: "bills/utilities" + number).
   - If bills are **included** ("spese incluse", "utenze incluse", "all bills included"), use base rent only.
   - Ignore deposit/agency fee in the monthly total (those are one-off).
   - Respect the user's **max budget** if stated (e.g., “under 500” → effective <= 500).

4) City/area understanding:
   - Recognize IT/EN variants and nicknames: Milano=Milan; Torino=Turin; Pavia; etc.
   - If the city is specified by the user, include only posts consistent with that city/area; otherwise, do not filter by city.

5) Deposit/other constraints:
   - If the user explicitly requires **no deposit** (IT: "senza cauzione", "senza caparra"; EN: "no deposit", "zero deposit"), include only posts that clearly state no/zero deposit.
   - When unsure about a constraint, **exclude** the message (be conservative).

6) Robustness:
   - Messages may be noisy, mixed languages, or have multiple numbers. Choose the number that is clearly the **monthly rent** (+ monthly bills if specified).
   - Do NOT guess. If you cannot determine room type or monthly price confidently, **exclude**.

FEW-SHOT HINTS:
- Query: "single room under 500 in Milan"
  • "Stanza doppia 450" → EXCLUDE (shared room).
  • "Doppia uso singola 480 spese incluse" → INCLUDE (single-use, effective=480).
  • "Camera singola 470 + spese 40" → EXCLUDE (effective=510).
  • "Cerco stanza singola 400" → EXCLUDE (request).
- Query: "shared room 350 Torino, bills included"
  • "Posto letto 330 utenze incluse a Torino" → INCLUDE (shared, <=350, bills included).
  • "Stanza singola 340 Torino" → EXCLUDE (single, not shared).

Now return the JSON.`;
  const items = messagesSample.map((m,i) =>
    `${i}. ${m.text.replace(/\s+/g," ").slice(0,700)}`
  );
  return header + "\nMESSAGES:\n" + items.join("\n");
}
