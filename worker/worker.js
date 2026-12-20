// Crater Clash online rooms (Cloudflare Worker + Durable Object)
// Copyright (c) 2026 Nitesh Turaga. All rights reserved.
//
// Every room code gets its own small Durable Object. The host's page runs the
// game; this only passes messages between the host and up to 7 players.
// It runs on the Workers Free plan: if a daily free limit is ever reached,
// rooms stop working until the next day. Nothing here can charge money.
//
// Messages (plain text, kept short to save traffic):
//   room -> anyone : "!ok" joined, "!taken" code in use, "!none" no such room,
//                    "!full" 8 already in, "!closed" host left
//   room -> host   : "+id" player arrived, "-id" player left, "id:{json}" from player
//   host -> room   : "id:{json}" to one player, "*:{json}" to every player
//   player -> room : "{json}" (passed to the host as "id:{json}")
//   "ping" gets "pong" without waking the room.

import { DurableObject } from 'cloudflare:workers';

const ALLOWED_ORIGINS = ['https://nturaga.github.io'];
const MAX_IN_ROOM = 8;            // host + 7 players
const MAX_MESSAGE = 96 * 1024;    // a full snapshot with terrain is about 10 KB
const PLAYER_PER_SEC = 40;        // aiming sends at most 20 a second
const HOST_PER_SEC = 120;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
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
    const wantHost = new URL(request.url).searchParams.get('host') === '1';
    const [client, server] = Object.values(new WebSocketPair());
    const host = this.host();
    if (wantHost && host) this.refuse(server, 'taken');
    else if (!wantHost && !host) this.refuse(server, 'none');
    else if (this.live().length >= MAX_IN_ROOM) this.refuse(server, 'full');
    else if (wantHost) { this.ctx.acceptWebSocket(server, ['host']); server.send('!ok'); }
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
      for (const p of this.players(ws)) { try { p.send('!closed'); p.close(1000, 'host left'); } catch (e) { /* gone */ } }
    } else {
      const h = this.host(ws);
      if (h) { try { h.send('-' + this.idOf(ws)); } catch (e) { /* gone */ } }
    }
  }
}
