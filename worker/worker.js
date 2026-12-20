// Crater Clash relay passwords (Cloudflare Worker)
// Copyright (c) 2026 Nitesh Turaga. All rights reserved.
//
// Hands the game short-lived TURN relay logins made from your Cloudflare TURN key,
// so players behind strict home or phone networks can still connect.
// The key itself stays here as two Worker secrets and never appears in the game page:
//   TURN_KEY_ID         the TURN key's ID
//   TURN_KEY_API_TOKEN  the TURN key's secret (shown once when you create the key)

const ALLOWED_ORIGINS = ['https://nturaga.github.io'];  // only the game's own site may ask
const TTL_SECONDS = 4 * 60 * 60;                          // each login works for 4 hours, enough for a game night

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = ALLOWED_ORIGINS.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': allowed ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Cache-Control': 'no-store',
      'Vary': 'Origin',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    // Opening this address directly in a browser shows "Not allowed": that means the Worker is running.
    if (request.method !== 'GET' || !allowed) return new Response('Not allowed', { status: 403, headers: cors });
    if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return json({ error: 'secrets not set' }, 500, cors);

    const res = await fetch(
      'https://rtc.live.cloudflare.com/v1/turn/keys/' + encodeURIComponent(env.TURN_KEY_ID) + '/credentials/generate-ice-servers',
      {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + env.TURN_KEY_API_TOKEN, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ttl: TTL_SECONDS }),
      },
    );
    if (!res.ok) return json({ error: 'relay unavailable' }, 502, cors);
    const data = await res.json();
    // Browsers refuse relay addresses on port 53, so leave those out.
    const iceServers = (data.iceServers || [])
      .map(s => ({ ...s, urls: [].concat(s.urls || []).filter(u => !/:53(\?|$)/.test(u)) }))
      .filter(s => s.urls.length);
    return json({ iceServers }, 200, cors);
  },
};

function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}
