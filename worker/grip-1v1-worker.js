import { DurableObject } from "cloudflare:workers";

// GRIP / PRESSURE – Realtime 1v1 MatchRoom Durable Object (WebSocket Hibernation API)
// Runs on Cloudflare Workers Free Plan (SQLite-backed DO, 20:1 incoming WS billing, outgoing free).

export class MatchRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong")
    );
  }

  _getSocketsByRole() {
    const sockets = this.ctx.getWebSockets();
    let p1 = null;
    let p2 = null;
    for (const ws of sockets) {
      const tags = this.ctx.getTags(ws);
      if (tags.includes("p1") && !p1) p1 = ws;
      else if (tags.includes("p2") && !p2) p2 = ws;
    }
    return { p1, p2, all: sockets };
  }

  _safeSend(ws, obj) {
    if (!ws) return;
    try {
      ws.send(JSON.stringify(obj));
    } catch (_) {
      // Socket already closing/closed
    }
  }

  async fetch(request) {
    const url = new URL(request.url);
    const upgrade = request.headers.get("Upgrade");
    if (!upgrade || upgrade.toLowerCase() !== "websocket") {
      return new Response("Expected WebSocket upgrade", { status: 426 });
    }

    const roomCode = (url.searchParams.get("room") || "ROOM").toUpperCase();
    const mode = url.searchParams.get("mode") === "level1" ? "level1" : "level2";
    const { p1, p2 } = this._getSocketsByRole();

    let role = null;
    if (!p1) {
      role = "p1";
    } else if (!p2) {
      role = "p2";
    } else {
      // Room already has 2 active players
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      server.accept();
      this._safeSend(server, { type: "room_full", room: roomCode });
      server.close(1008, "Room full");
      return new Response(null, { status: 101, webSocket: client });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    // Accept using WebSocket Hibernation API (zero idle compute cost!)
    this.ctx.acceptWebSocket(server, [role, roomCode]);
    server.serializeAttachment({ role, room: roomCode, mode });

    const updated = this._getSocketsByRole();
    const count = (updated.p1 ? 1 : 0) + (updated.p2 ? 1 : 0);

    // Retrieve room mode from host if guest joins
    let activeMode = mode;
    if (role === "p2" && updated.p1) {
      const hostMeta = updated.p1.deserializeAttachment();
      if (hostMeta && hostMeta.mode) activeMode = hostMeta.mode;
    }

    this._safeSend(server, {
      type: "joined",
      role,
      room: roomCode,
      players: count,
      mode: activeMode
    });

    // Notify opponent when 2nd player joins
    const peer = role === "p1" ? updated.p2 : updated.p1;
    if (peer) {
      this._safeSend(peer, {
        type: "peer_joined",
        room: roomCode,
        players: count,
        peerRole: role
      });
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, message) {
    if (typeof message !== "string") return;

    let data;
    try {
      data = JSON.parse(message);
    } catch (_) {
      return;
    }

    // Immediate server echo for live RTT measurement
    if (data.type === "rtt_ping") {
      this._safeSend(ws, { type: "rtt_pong", ts: data.ts });
      return;
    }

    const tags = this.ctx.getTags(ws);
    const senderRole = tags.includes("p1") ? "p1" : "p2";

    // Keep host's chosen mode updated on attachment
    if (senderRole === "p1" && data.type === "mode_change" && data.mode) {
      const att = ws.deserializeAttachment() || {};
      ws.serializeAttachment({ ...att, mode: data.mode });
    }

    const { p1, p2 } = this._getSocketsByRole();
    const target = senderRole === "p1" ? p2 : p1;
    if (target) {
      try {
        target.send(message);
      } catch (_) {
        // Ignore send errors on closing peer
      }
    }
  }

  async webSocketClose(ws) {
    const tags = this.ctx.getTags(ws);
    const leftRole = tags.includes("p1") ? "p1" : "p2";
    const { p1, p2 } = this._getSocketsByRole();
    const remaining = leftRole === "p1" ? p2 : p1;
    if (remaining && remaining !== ws) {
      this._safeSend(remaining, { type: "peer_left", leftRole });
    }
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type"
    };

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (url.pathname === "/health" || url.pathname === "/") {
      return Response.json(
        { ok: true, service: "grip-pressure-1v1", protocol: "ws-hibernation-v1" },
        { headers: corsHeaders }
      );
    }

    // WebSocket room route: /ws/ABCD
    const match = url.pathname.match(/^\/ws\/([A-Za-z0-9_-]{2,16})$/);
    if (match) {
      const roomCode = match[1].toUpperCase();
      const stub = env.ROOMS.getByName(roomCode);
      const forwardUrl = new URL(request.url);
      forwardUrl.searchParams.set("room", roomCode);
      return stub.fetch(new Request(forwardUrl.toString(), request));
    }

    return new Response("Not Found", { status: 404, headers: corsHeaders });
  }
};
