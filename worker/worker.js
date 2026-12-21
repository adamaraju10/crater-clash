// Crater Clash online rooms (Cloudflare Worker + Durable Object)
// Copyright (c) 2026 Nitesh Turaga. All rights reserved.
//
// Every room code gets its own small Durable Object. The host's page runs the
// game; this only passes messages between the host and up to 9 players.
// It runs on the Workers Free plan: if a daily free limit is ever reached,
// rooms stop working until the next day. Nothing here can charge money.
//
// It also takes feedback from the game's Suggestion box (POST /feedback) and files it as a
// GitHub issue on the game's repo. That needs a Worker secret named GITHUB_TOKEN: a fine-grained
// GitHub token for this one repo with Issues set to Read and write. Without it, feedback is turned away.
//
// Messages (plain text, kept short to save traffic):
//   room -> anyone : "!ok" joined, "!taken" code in use, "!none" no such room,
//                    "!full" 10 already in, "!closed" host ended the room
//   room -> player : "!away" host's connection dropped (players stay), "!back" host returned
//   room -> host   : "=id,id" players in the room (right after "!ok"), "+id" player arrived,
//                    "-id" player left, "id:{json}" from player
//   host -> room   : "id:{json}" to one player, "*:{json}" to every player, "bye" end the room
// A host whose phone drops the connection (for example while sharing the link)
// can come back to the same code with the same key and carry on.
//   player -> room : "{json}" (passed to the host as "id:{json}")
//   "ping" gets "pong" without waking the room.

import { DurableObject } from 'cloudflare:workers';

const ALLOWED_ORIGINS = ['https://nturaga.github.io'];
const MAX_IN_ROOM = 10;           // host + 9 players
const MAX_MESSAGE = 96 * 1024;    // a full snapshot with terrain is about 10 KB
const PLAYER_PER_SEC = 40;        // aiming sends at most 20 a second
const HOST_PER_SEC = 120;

const REPO = 'nturaga/crater-clash';
const recent = new Map();   // IP -> times of recent feedback, to keep the issue list free of spam (best effort)
function cors(body, status) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': ALLOWED_ORIGINS[0], 'Vary': 'Origin' } });
}
async function feedback(request, env) {
  if (!ALLOWED_ORIGINS.includes(request.headers.get('Origin') || '')) return new Response('Not allowed', { status: 403 });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Access-Control-Allow-Origin': ALLOWED_ORIGINS[0], 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' } });
  if (request.method !== 'POST') return cors({ error: 'post only' }, 405);
  if (!env.GITHUB_TOKEN) return cors({ error: 'not set up' }, 503);
  const ip = request.headers.get('CF-Connecting-IP') || 'x', now = Date.now();
  const times = (recent.get(ip) || []).filter(t => now - t < 3600000);
  if (times.length >= 5) return cors({ error: 'too many' }, 429);
  let d = null; try { d = JSON.parse((await request.text()).slice(0, 4000)); } catch (e) { return cors({ error: 'bad request' }, 400); }
  const clean = v => String(v || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim();
  const text = clean(d && d.text).slice(0, 1500), name = clean(d && d.name).replace(/\s+/g, ' ').slice(0, 24);
  if (text.length < 3) return cors({ error: 'empty' }, 400);
  times.push(now); recent.set(ip, times);
  const title = 'Feedback: ' + text.replace(/\s+/g, ' ').slice(0, 60) + (text.length > 60 ? '...' : '');
  const body = text + '\n\n---\nSent from the Suggestion box in the game' + (name ? ' by ' + name : '') + '.';
  const r = await fetch('https://api.github.com/repos/' + REPO + '/issues', {
    method: 'POST',
    headers: { 'Authorization': 'Bearer ' + env.GITHUB_TOKEN, 'Accept': 'application/vnd.github+json', 'User-Agent': 'crater-clash-feedback', 'Content-Type': 'application/json' },
    body: JSON.stringify({ title, body }),
  });
  return r.ok ? cors({ ok: true }, 200) : cors({ error: 'github ' + r.status }, 502);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/feedback') return feedback(request, env);
    const m = url.pathname.match(/^\/room\/([A-Z0-9]{4,8})$/);
    if (!m) return new Response('Crater Clash rooms are running.', { status: 200, headers: { 'Content-Type': 'text/plain' } });
    const origin = request.headers.get('Origin') || '';
    if (!ALLOWED_ORIGINS.includes(origin)) return new Response('Not allowed', { status: 403 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected a game connection', { status: 426 });
    const room = env.ROOMS.get(env.ROOMS.idFromName(m[1]));
    return room.fetch(request);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.counts = new Map();   // messages per socket per second (resets if the room sleeps, which is fine)
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  live(except) { return this.ctx.getWebSockets().filter(ws => ws !== except && ws.readyState === 1 && !this.ctx.getTags(ws).includes('gone')); }
  players(except) { return this.live(except).filter(ws => !this.ctx.getTags(ws).includes('host')); }
  host(except) { return this.ctx.getWebSockets('host').find(ws => ws !== except && ws.readyState === 1) || null; }
  idOf(ws) { const t = this.ctx.getTags(ws).find(t => t.startsWith('p:')); return t ? t.slice(2) : ''; }

  refuse(server, why) {
    this.ctx.acceptWebSocket(server, ['gone']);
    server.send('!' + why);
    server.close(4000, why);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const wantHost = url.searchParams.get('host') === '1';
    const key = (url.searchParams.get('key') || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 32);
    const [client, server] = Object.values(new WebSocketPair());
    const host = this.host();
    if (wantHost) {
      const players = this.players();
      const saved = players.length ? await this.ctx.storage.get('key') : null;
      if (host || (players.length && saved && saved !== key)) this.refuse(server, 'taken');
      else {
        if (!players.length || saved !== key) await this.ctx.storage.put('key', key);
        this.ctx.acceptWebSocket(server, ['host']);
        server.send('!ok');
        server.send('=' + players.map(p => this.idOf(p)).join(','));
        for (const p of players) { try { p.send('!back'); } catch (e) { /* gone */ } }
      }
    }
    else if (!host) this.refuse(server, 'none');
    else if (this.live().length >= MAX_IN_ROOM) this.refuse(server, 'full');
    else {
      const id = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join('');
      this.ctx.acceptWebSocket(server, ['p:' + id]);
      server.send('!ok');
      host.send('+' + id);
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  tooFast(ws, isHost) {
    const now = Math.floor(Date.now() / 1000);
    let c = this.counts.get(ws);
    if (!c || c.sec !== now) { c = { sec: now, n: 0 }; this.counts.set(ws, c); }
    return ++c.n > (isHost ? HOST_PER_SEC : PLAYER_PER_SEC);
  }

  async webSocketMessage(ws, msg) {
    if (typeof msg !== 'string' || msg.length > MAX_MESSAGE) return;
    const tags = this.ctx.getTags(ws);
    if (tags.includes('gone')) return;
    const isHost = tags.includes('host');
    if (this.tooFast(ws, isHost)) return;
    if (isHost) {
      if (msg === 'bye') { this.endRoom(ws); return; }
      const k = msg.indexOf(':');
      if (k < 1) return;
      const to = msg.slice(0, k), body = msg.slice(k + 1);
      const targets = to === '*' ? this.players(ws) : this.ctx.getWebSockets('p:' + to);
      for (const p of targets) { try { if (p.readyState === 1) p.send(body); } catch (e) { /* gone */ } }
    } else {
      const h = this.host();
      if (h) { try { h.send(this.idOf(ws) + ':' + msg); } catch (e) { /* gone */ } }
    }
  }

  async webSocketClose(ws, code) { this.left(ws, code); }
  async webSocketError(ws) { this.left(ws, 1011); }

  left(ws, code) {
    this.counts.delete(ws);
    const tags = this.ctx.getTags(ws);
    try { ws.close(code >= 3000 && code < 5000 ? code : 1000, 'bye'); } catch (e) { /* already closed */ }
    if (tags.includes('gone')) return;
    if (tags.includes('host')) {
      // keep the players: the host may be back in a moment
      for (const p of this.players(ws)) { try { p.send('!away'); } catch (e) { /* gone */ } }
    } else {
      const h = this.host(ws);
      if (h) { try { h.send('-' + this.idOf(ws)); } catch (e) { /* gone */ } }
    }
    if (!this.live(ws).length) this.ctx.storage.delete('key');
  }

  endRoom(hostWs) {
    for (const p of this.players(hostWs)) { try { p.send('!closed'); p.close(1000, 'room closed'); } catch (e) { /* gone */ } }
    this.ctx.storage.delete('key');
    try { hostWs.close(1000, 'room closed'); } catch (e) { /* gone */ }
  }
}
