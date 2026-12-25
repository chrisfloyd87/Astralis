import type { ChatMessage, RemotePilotState, SpaceStation } from '../types/game';

export interface MultiplayerCallbacks {
  onStatus: (connected: boolean, roomCode: string, universeSeed?: string) => void;
  onPilotsSync: (pilots: RemotePilotState[]) => void;
  onPilotUpdate: (pilot: RemotePilotState) => void;
  onPilotLeft: (pilotId: string) => void;
  onPilotFired: (evt: {
    pilotId: string;
    systemId: string;
    origin: [number, number, number];
    direction: [number, number, number];
    color: string;
  }) => void;
  onStationSync: (station: SpaceStation) => void;
  onChatHistory: (messages: ChatMessage[]) => void;
  onChatMessage: (message: ChatMessage) => void;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private roomCode = 'FRONTIER-01';
  private pilotId = `pilot_${Math.random().toString(36).slice(2, 10)}`;
  private callsign = 'Commander';
  private universeSeed = 'ORION-4096';
  private systemId = 'sys-0';
  private chassis = 'interceptor';
  private hullColor = '#38bdf8';
  private thrusterColor = '#06b6d4';
  private callbacks: MultiplayerCallbacks;
  private closedManually = false;
  private lastSendTime = 0;

  constructor(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
  }

  public getPilotId(): string {
    return this.pilotId;
  }

  public connect(params: {
    roomCode: string;
    callsign: string;
    universeSeed: string;
    systemId: string;
    chassis: string;
    hullColor: string;
    thrusterColor: string;
    pilotId?: string;
  }) {
    this.closedManually = false;
    this.roomCode = params.roomCode.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16) || 'FRONTIER-01';
    this.callsign = params.callsign;
    this.universeSeed = params.universeSeed;
    this.systemId = params.systemId;
    this.chassis = params.chassis;
    this.hullColor = params.hullColor;
    this.thrusterColor = params.thrusterColor;
    if (params.pilotId) this.pilotId = params.pilotId;

    this.openSocket();
  }

  private openSocket() {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/multiplayer`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'room:join',
            roomCode: this.roomCode,
            pilotId: this.pilotId,
            callsign: this.callsign,
            universeSeed: this.universeSeed,
            systemId: this.systemId,
            chassis: this.chassis,
            hullColor: this.hullColor,
            thrusterColor: this.thrusterColor,
          }),
        );
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data));
          if (msg.type === 'room:init') {
            this.callbacks.onStatus(true, msg.roomCode, msg.universeSeed);
            if (Array.isArray(msg.pilots)) {
              this.callbacks.onPilotsSync(msg.pilots);
            }
            if (Array.isArray(msg.stations)) {
              for (const st of msg.stations) {
                this.callbacks.onStationSync(st);
              }
            }
            if (Array.isArray(msg.chat)) {
              this.callbacks.onChatHistory(msg.chat);
            }
          } else if (msg.type === 'pilot:joined' || msg.type === 'pilot:state') {
            if (msg.pilot) this.callbacks.onPilotUpdate(msg.pilot);
          } else if (msg.type === 'pilot:left') {
            if (msg.pilotId) this.callbacks.onPilotLeft(msg.pilotId);
          } else if (msg.type === 'pilot:fired') {
            this.callbacks.onPilotFired(msg);
          } else if (msg.type === 'station:sync' && msg.station) {
            this.callbacks.onStationSync(msg.station);
          } else if (msg.type === 'chat:message' && msg.message) {
            this.callbacks.onChatMessage(msg.message);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        this.callbacks.onStatus(false, this.roomCode);
        if (!this.closedManually) {
          this.reconnectTimer = window.setTimeout(() => this.openSocket(), 3000);
        }
      };

      ws.onerror = () => {
        // close handler will schedule reconnect
      };
    } catch {
      this.callbacks.onStatus(false, this.roomCode);
    }
  }

  private lastSentPos: [number, number, number] = [0, 0, 0];

  public sendPilotState(state: {
    systemId: string;
    position: [number, number, number];
    quaternion: [number, number, number, number];
    chassis: string;
    hullColor: string;
    thrusterColor: string;
    callsign: string;
    boosting: boolean;
  }) {
    if (document.hidden) return;
    const now = performance.now();
    if (now - this.lastSendTime < 120) return; // ~8Hz bandwidth-efficient sync
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const dx = state.position[0] - this.lastSentPos[0];
    const dy = state.position[1] - this.lastSentPos[1];
    const dz = state.position[2] - this.lastSentPos[2];
    const movedSq = dx * dx + dy * dy + dz * dz;
    if (movedSq < 0.04 && state.systemId === this.systemId && now - this.lastSendTime < 2500) {
      return;
    }

    this.lastSendTime = now;
    this.lastSentPos = [...state.position];
    this.systemId = state.systemId;
    this.ws.send(JSON.stringify({ type: 'pilot:update', ...state }));
  }

  public sendFire(
    systemId: string,
    origin: [number, number, number],
    direction: [number, number, number],
    color: string,
  ) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'pilot:fire', systemId, origin, direction, color }));
  }

  public sendStationBuilt(station: SpaceStation) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'station:built', station }));
  }

  public sendChat(text: string, systemName: string) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'chat:send', text, systemName }));
  }

  public disconnect() {
    this.closedManually = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
