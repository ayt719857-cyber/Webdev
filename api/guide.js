// Server function: keeps the Gemini key secret and only answers signed-in users.
const RULES = "You are a patient web development teacher for beginners. Reply in the learner's language (English, Hindi or Hinglish) in plain text without markdown symbols. First give a short numbered plan, then explain only the current step with short code if needed, and ask them to say 'next step' when done.";
const hits = new Map(); // simple per-user limit, per server instance

export default async function handler(req, res) {
  const fail = (code, error) => res.status(code).json({ error });
  if (req.method !== "POST") return fail(405, "Use POST.");
  const { GEMINI_API_KEY, FIREBASE_API_KEY, GEMINI_MODEL = "gemini-3.6-flash" } = process.env;
  if (!GEMINI_API_KEY || !FIREBASE_API_KEY) return fail(500, "Server keys are not set.");
  try {
    const idToken = (req.headers.authorization || "").replace(/^Bearer /, "");
    if (!idToken) return fail(401, "Please log in.");
    const check = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_API_KEY,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken }) });
    const user = check.ok && (await check.json()).users?.[0];
    if (!user) return fail(401, "Please log in again.");

    const now = Date.now();
    const recent = (hits.get(user.localId) || []).filter(t => now - t < 60000);
    if (recent.length >= 8) return fail(429, "Too many questions. Wait one minute.");
    hits.set(user.localId, [...recent, now]);

    const turns = Array.isArray(req.body?.turns) ? req.body.turns.slice(-11) : [];
    while (turns.length && turns[0]?.role !== "user") turns.shift();
    if (!turns.length || turns.at(-1).role !== "user") return fail(400, "Ask a question first.");
    const contents = turns.map(t => ({ role: t.role === "user" ? "user" : "model", parts: [{ text: String(t.text || "").slice(0, 6000) }] }));

    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: RULES }] }, contents })
    });
    const data = await r.json();
    if (!r.ok) { console.error(r.status, data?.error?.message); return fail(502, "Gemini error " + r.status + ". Check the key and model name."); }
    const text = (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("");
    if (!text) return fail(502, "The guide gave no answer. Try asking differently.");
    return res.status(200).json({ text });
  } catch (e) {
    console.error(e);
    return fail(500, "Something went wrong. Try again.");
  }
}
