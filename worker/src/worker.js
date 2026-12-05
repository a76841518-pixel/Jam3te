// Cloudflare Worker — Quiz API

// التحقق من Firebase ID Token باستخدام Google JWKS
const FIREBASE_JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

let jwksCache = null;
let jwksCacheTime = 0;

async function getJwks() {
  if (jwksCache && Date.now() - jwksCacheTime < 3600_000) return jwksCache;
  const res = await fetch(FIREBASE_JWKS_URL);
  const data = await res.json();
  jwksCache = data.keys;
  jwksCacheTime = Date.now();
  return jwksCache;
}

function base64UrlDecode(str) {
  str = str.replace(/-/g, '+').replace(/_/g, '/');
  while (str.length % 4) str += '=';
  const bin = atob(str);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function verifyFirebaseToken(token, projectId) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [headerB64, payloadB64, sigB64] = parts;
    const header = JSON.parse(new TextDecoder().decode(base64UrlDecode(headerB64)));
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecode(payloadB64)));

    if (payload.exp * 1000 < Date.now()) return null;
    if (payload.aud !== projectId) return null;
    if (payload.iss !== `https://securetoken.google.com/${projectId}`) return null;

    const keys = await getJwks();
    const jwk = keys.find(k => k.kid === header.kid);
    if (!jwk) return null;

    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const data = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const sig = base64UrlDecode(sigB64);
    const valid = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, sig, data);
    if (!valid) return null;

    return { uid: payload.sub, email: payload.email || null, name: payload.name || null, picture: payload.picture || null };
  } catch {
    return null;
  }
}

// CORS
function cors(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  };
}

function json(data, status = 200, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...cors(origin) },
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || env.ALLOWED_ORIGIN || '*';

    if (request.method === 'OPTIONS') return new Response(null, { headers: cors(origin) });

    // المصادقة
    let user = null;
    const authHeader = request.headers.get('Authorization');
    if (authHeader?.startsWith('Bearer ')) {
      user = await verifyFirebaseToken(authHeader.slice(7), env.FIREBASE_PROJECT_ID);
    }

    const path = url.pathname;
    const method = request.method;

    try {
      // ضمان وجود اللاعب
      if (user) await ensurePlayer(env, user);

      // ===== GET /api/questions =====
      if (path === '/api/questions' && method === 'GET') {
        const category = url.searchParams.get('category') || 'general';
        const limit = Math.min(parseInt(url.searchParams.get('limit') || '10'), 50);
        const cacheKey = `q:${category}:${limit}`;

        const cached = await env.CACHE.get(cacheKey);
        if (cached) return json({ questions: JSON.parse(cached) }, 200, origin);

        const rows = await env.DB.prepare(
          `SELECT id, category, question, options, correct_index as correct, difficulty
           FROM questions WHERE category = ? AND active = 1
           ORDER BY RANDOM() LIMIT ?`
        ).bind(category, limit).all();

        const questions = (rows.results || []).map(r => ({
          id: r.id, category: r.category, question: r.question,
          options: JSON.parse(r.options), correct: r.correct, difficulty: r.difficulty,
        }));

        await env.CACHE.put(cacheKey, JSON.stringify(questions), { expirationTtl: 300 });
        return json({ questions }, 200, origin);
      }

      // ===== POST /api/scores =====
      if (path === '/api/scores' && method === 'POST') {
        if (!user) return json({ error: 'unauthorized' }, 401, origin);
        const body = await request.json();
        const { mode, category, score, correct, wrong, max_combo, duration_ms } = body;

        if (typeof score !== 'number' || score < 0 || score > 100000) {
          return json({ error: 'invalid score' }, 400, origin);
        }

        await env.DB.prepare(
          `INSERT INTO scores (uid, mode, category, score, correct, wrong, max_combo, duration_ms)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(user.uid, mode, category, score, correct || 0, wrong || 0, max_combo || 0, duration_ms || 0).run();

        // تحديث اللاعب + العملات
        const coinsEarned = Math.floor(score / 10);
        await env.DB.prepare(
          `UPDATE players SET
             total_score = total_score + ?,
             games = games + 1,
             best_score = MAX(best_score, ?),
             coins = coins + ?,
             xp = xp + ?,
             level = 1 + ((xp + ?) / 100)
           WHERE uid = ?`
        ).bind(score, score, coinsEarned, Math.floor(score/10), Math.floor(score/10), user.uid).run();

        await env.CACHE.delete(`lb:${mode}`);
        return json({ ok: true, coins_earned: coinsEarned }, 200, origin);
      }

      // ===== GET /api/leaderboard =====
      if (path === '/api/leaderboard' && method === 'GET') {
        const mode = url.searchParams.get('mode') || 'quick';
        const limit = Math.min(parseInt(url.searchParams.get('limit') || '20'), 100);
        const cacheKey = `lb:${mode}`;

        const cached = await env.CACHE.get(cacheKey);
        if (cached) return json({ leaderboard: JSON.parse(cached) }, 200, origin);

        const rows = await env.DB.prepare(
          `SELECT p.uid, p.name, p.avatar, MAX(s.score) as score
           FROM scores s JOIN players p ON p.uid = s.uid
           WHERE s.mode = ?
           GROUP BY p.uid
           ORDER BY score DESC LIMIT ?`
        ).bind(mode, limit).all();

        const lb = rows.results || [];
        await env.CACHE.put(cacheKey, JSON.stringify(lb), { expirationTtl: 60 });
        return json({ leaderboard: lb }, 200, origin);
      }

      // ===== GET /api/profile =====
      if (path === '/api/profile' && method === 'GET') {
        if (!user) return json({ error: 'unauthorized' }, 401, origin);
        const player = await env.DB.prepare('SELECT * FROM players WHERE uid = ?').bind(user.uid).first();
        const recent = await env.DB.prepare(
          `SELECT mode, score, correct, wrong, created_at FROM scores
           WHERE uid = ? ORDER BY created_at DESC LIMIT 5`
        ).bind(user.uid).all();

        // ترتيب عالمي
        const rankRow = await env.DB.prepare(
          `SELECT COUNT(*) + 1 as rank FROM (
             SELECT uid, MAX(score) as best FROM scores GROUP BY uid HAVING best > ?
           )`
        ).bind(player?.best_score || 0).first();

        return json({
          ...(player || {}),
          rank: rankRow?.rank || null,
          recent: recent.results || [],
        }, 200, origin);
      }

      // ===== POST /api/achievements =====
      if (path === '/api/achievements' && method === 'POST') {
        if (!user) return json({ error: 'unauthorized' }, 401, origin);
        const { id } = await request.json();
        if (!id) return json({ error: 'missing id' }, 400, origin);
        await env.DB.prepare(
          `INSERT OR IGNORE INTO achievements (uid, achievement_id) VALUES (?, ?)`
        ).bind(user.uid, id).run();
        // مكافأة
        await env.DB.prepare(`UPDATE players SET coins = coins + 50 WHERE uid = ?`).bind(user.uid).run();
        return json({ ok: true, reward: 50 }, 200, origin);
      }

      // ===== POST /api/shop/buy =====
      if (path === '/api/shop/buy' && method === 'POST') {
        if (!user) return json({ error: 'unauthorized' }, 401, origin);
        const { item } = await request.json();
        const prices = { pack_fifty: 100, pack_freeze: 150, pack_skip: 120, avatar_gold: 500 };
        const price = prices[item];
        if (!price) return json({ error: 'invalid item' }, 400, origin);

        const player = await env.DB.prepare('SELECT coins FROM players WHERE uid = ?').bind(user.uid).first();
        if ((player?.coins || 0) < price) return json({ error: 'insufficient coins' }, 400, origin);

        await env.DB.prepare('UPDATE players SET coins = coins - ? WHERE uid = ?').bind(price, user.uid).run();
        return json({ ok: true }, 200, origin);
      }

      return json({ error: 'not found', path }, 404, origin);
    } catch (err) {
      return json({ error: err.message }, 500, origin);
    }
  },
};

async function ensurePlayer(env, user) {
  const existing = await env.DB.prepare('SELECT uid FROM players WHERE uid = ?').bind(user.uid).first();
  if (!existing) {
    await env.DB.prepare(
      'INSERT INTO players (uid, name, avatar) VALUES (?, ?, ?)'
    ).bind(user.uid, user.name || 'لاعب', user.picture || null).run();
  }
}