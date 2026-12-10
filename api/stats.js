// GET /api/stats: live app numbers for the homepage and /numbers.
//
// Calls the public_stats() function in Supabase with the publishable anon key
// (the same one the share pages use). That function returns aggregate counts
// only, never a row about a person. Vercel's CDN caches the answer for an
// hour, so a busy page costs one database call per hour.
//
// If Supabase is unreachable or SUPABASE_ANON_KEY isn't set, it answers with
// the snapshot in src/data/stats.json and says so (`source: "snapshot"`).

import { createRequire } from 'node:module';

// The file tracer doesn't follow this require; vercel.json's includeFiles ships it.
const snapshot = createRequire(import.meta.url)('../src/data/stats.json');

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://cimbjzqcqkaenxgufhwi.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;

// Only these keys leave this function, whatever public_stats() grows into.
const LIVE_KEYS = Object.keys(snapshot.live);

const pick = (stats) => {
  const out = {};
  for (const key of LIVE_KEYS) {
    const value = stats?.[key];
    out[key] = typeof value === 'number' && Number.isFinite(value) ? value : snapshot.live[key];
  }
  return out;
};

const fetchLive = async () => {
  if (!SUPABASE_ANON_KEY) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/public_stats`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json',
      },
      body: '{}',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const body = await res.json();
    return body && typeof body === 'object' ? body : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
};

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    return res.status(405).end();
  }
  const live = await fetchLive();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Cache-Control',
    live ? 'public, s-maxage=3600, stale-while-revalidate=86400' : 'public, s-maxage=300',
  );
  return res.status(200).json({
    source: live ? 'live' : 'snapshot',
    generatedAt: live?.generated_at ?? snapshot.asOf,
    live: pick(live),
    store: snapshot.store,
    monthly: snapshot.monthly,
  });
}
