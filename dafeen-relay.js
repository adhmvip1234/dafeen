// DAFEEN relay: one Durable Object per room code, dumb broadcast pipe.
// Clients connect to wss://<worker>/room/<CODE> and every message is forwarded
// to the other sockets in that room. No game logic here.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/health') {
      return new Response('ok', { headers: { 'content-type': 'text/plain', 'access-control-allow-origin': '*' } });
    }

    const m = url.pathname.match(/^\/room\/([A-Za-z0-9]{3,16})$/);
    if (!m) return new Response('bad room', { status: 400 });
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('expected websocket', { status: 426 });

    const stub = env.ROOMS.get(env.ROOMS.idFromName(m[1].toUpperCase()));
    return stub.fetch(request);
  },
};

export class Room {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];

    // Hibernation API: the object can be evicted while sockets stay open.
    this.state.acceptWebSocket(server);

    const peers = this.state.getWebSockets().filter((ws) => ws !== server).length;
    try {
      server.send(JSON.stringify({ t: 'sys', peers }));
    } catch (e) {}

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    for (const peer of this.state.getWebSockets()) {
      if (peer === ws) continue;
      try {
        peer.send(message);
      } catch (e) {}
    }
  }

  async webSocketClose(ws) {
    try { ws.close(); } catch (e) {}
  }

  async webSocketError(ws) {
    try { ws.close(); } catch (e) {}
  }
}
