// ============================================================
// Vercel Serverless Function: /api/gemini
// Gemini API key গুলো এখন শুধু এই সার্ভারে (Vercel Environment Variables-এ) থাকে।
// ব্রাউজার/GitHub-এ কোনো key যায় না।
//
// Vercel -> Settings -> Environment Variables:
//   GEMINI_API_KEYS = key1,key2,key3      (কমা দিয়ে আলাদা; অথবা GEMINI_API_KEY_1, _2 ...)
//   FIREBASE_API_KEY = (optional) না দিলে নিচের ডিফল্ট ব্যবহার হবে
// ============================================================

const DEFAULT_FIREBASE_API_KEY = "AIzaSyDU2PnZQwfNmQXohsaMQLuu0KnxjVJ_FBY"; // Firebase web key — এটা পাবলিক হওয়ার জন্যই বানানো

function getServerKeys() {
  const list = [];
  const push = (v) => String(v || "").split(/[\s,]+/).forEach((k) => { if (k) list.push(k); });
  push(process.env.GEMINI_API_KEYS);
  push(process.env.GEMINI_API_KEY);
  for (let i = 1; i <= 10; i++) push(process.env["GEMINI_API_KEY_" + i]);
  return Array.from(new Set(list));
}

// শুধু login করা + email verified টিচার API ব্যবহার করতে পারবে (অন্যরা তোমার key খরচ করতে পারবে না)
async function verifyTeacher(idToken) {
  if (!idToken) return null;
  const fbKey = process.env.FIREBASE_API_KEY || DEFAULT_FIREBASE_API_KEY;
  try {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    if (!r.ok) return null;
    const data = await r.json();
    const u = data.users && data.users[0];
    return u && u.emailVerified ? u : null;
  } catch (e) { return null; }
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ error: "Method not allowed" }); }

  const auth = String(req.headers.authorization || "");
  const idToken = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const user = await verifyTeacher(idToken);
  if (!user) return res.status(401).json({ error: "Please log in again (teacher login required).", fatal: true });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  body = body || {};
  const model = String(body.model || "gemini-3.5-flash-lite");
  const prompt = String(body.prompt || "");
  const extraKey = String(body.extraKey || "").trim();

  if (!/^[A-Za-z0-9._-]{1,80}$/.test(model)) return res.status(400).json({ error: "Invalid model name", fatal: true });
  if (!prompt || prompt.length > 120000) return res.status(400).json({ error: "Prompt missing or too large", fatal: true });

  const keys = getServerKeys();
  if (extraKey && !keys.includes(extraKey)) keys.push(extraKey);
  if (keys.length === 0) {
    return res.status(500).json({ error: "No Gemini key on the server. Add GEMINI_API_KEYS in Vercel -> Settings -> Environment Variables, then redeploy.", fatal: true });
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const start = Math.floor(Math.random() * keys.length);
  let lastStatus = 0, lastMsg = "", invalid = 0;

  for (let n = 0; n < keys.length; n++) {
    const key = keys[(start + n) % keys.length];
    let r;
    try {
      r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { responseMimeType: "application/json" },
        }),
      });
    } catch (e) { lastStatus = 502; lastMsg = "Network error: " + e.message; continue; }

    if (r.ok) {
      const data = await r.json();
      const text = ((data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [])
        .map((p) => p.text || "").join("");
      if (!text) {
        const why = (data.promptFeedback && data.promptFeedback.blockReason) || (data.candidates && data.candidates[0] && data.candidates[0].finishReason) || "";
        return res.status(502).json({ error: "Empty AI reply" + (why ? ` (${why})` : ""), fatal: true });
      }
      return res.status(200).json({ text });
    }

    const raw = await r.text().catch(() => "");
    let msg = raw;
    try { msg = JSON.parse(raw).error.message; } catch (e) { /* keep raw */ }
    lastStatus = r.status; lastMsg = String(msg).slice(0, 250);

    if (r.status === 429 || r.status >= 500) continue;                                   // limit / busy -> পরের key
    if (r.status === 401 || r.status === 403 || (r.status === 400 && /api key/i.test(msg))) { invalid++; continue; } // এই key কাজ করছে না
    return res.status(400).json({ error: `Gemini ${r.status}: ${lastMsg}`, fatal: true }); // যেমন ভুল model name
  }

  if (invalid === keys.length) return res.status(502).json({ error: "No working Gemini API key left. " + lastMsg, fatal: true });
  if (lastStatus === 429) return res.status(429).json({ error: "All keys hit their rate/quota limit. " + lastMsg, retry: true });
  return res.status(502).json({ error: `Gemini ${lastStatus}: ${lastMsg}`, retry: true });
};
