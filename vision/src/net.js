// Realtime 1v1 WebSocket Client for GRIP / PRESSURE (Cloudflare Workers + Durable Objects)
// Fully compatible with wss://grip-1v1.mio2322.workers.dev

export const WORKER_WS_BASE = 'wss://grip-1v1.mio2322.workers.dev';

export function generateRoomCode() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 4; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export class NetClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.role = null; // 'p1' | 'p2'
    this.room = null;
    this.connected = false;
    this.peerConnected = false;
    this.rttMs = null;
    this._pingTimer = null;
  }

  connect(roomCode, mode = 'level2') {
    this.disconnect();
    const clean = String(roomCode || '')
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, '')
      .slice(0, 12);
    if (clean.length < 2) return false;

    this.room = clean;
    const url = `${WORKER_WS_BASE}/ws/${encodeURIComponent(clean)}?mode=${encodeURIComponent(mode)}`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.addEventListener('open', () => {
      this.connected = true;
      this._startPingLoop();
      this.handlers.onOpen?.();
    });

    ws.addEventListener('message', (evt) => {
      if (typeof evt.data !== 'string') return;
      let msg;
      try {
        msg = JSON.parse(evt.data);
      } catch (_) {
        return;
      }

      if (msg.type === 'rtt_pong' && typeof msg.ts === 'number') {
        this.rttMs = Math.max(1, Math.round(performance.now() - msg.ts));
        this.handlers.onRtt?.(this.rttMs);
        return;
      }

      if (msg.type === 'joined') {
        this.role = msg.role;
        this.peerConnected = msg.players >= 2;
        this.handlers.onJoined?.(msg);
        return;
      }

      if (msg.type === 'peer_joined') {
        this.peerConnected = true;
        this.handlers.onPeerJoined?.(msg);
        return;
      }

      if (msg.type === 'peer_left') {
        this.peerConnected = false;
        this.handlers.onPeerLeft?.(msg);
        return;
      }

      if (msg.type === 'room_full') {
        this.handlers.onRoomFull?.(msg);
        this.disconnect();
        return;
      }

      this.handlers.onMessage?.(msg);
    });

    ws.addEventListener('close', () => {
      const wasConnected = this.connected;
      this._stopPingLoop();
      this.connected = false;
      this.peerConnected = false;
      if (this.ws === ws) {
        this.ws = null;
        this.handlers.onClose?.(wasConnected);
      }
    });

    ws.addEventListener('error', () => {
      this.handlers.onError?.();
    });

    return true;
  }

  send(obj) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(obj));
      return true;
    } catch (_) {
      return false;
    }
  }

  _startPingLoop() {
    this._stopPingLoop();
    const sendPing = () => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.send({ type: 'rtt_ping', ts: performance.now() });
      }
    };
    sendPing();
    this._pingTimer = setInterval(sendPing, 2500);
  }

  _stopPingLoop() {
    if (this._pingTimer) {
      clearInterval(this._pingTimer);
      this._pingTimer = null;
    }
  }

  disconnect() {
    this._stopPingLoop();
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try {
        old.close(1000, 'Client disconnect');
      } catch (_) {}
    }
    this.connected = false;
    this.peerConnected = false;
    this.role = null;
    this.room = null;
    this.rttMs = null;
  }
}
