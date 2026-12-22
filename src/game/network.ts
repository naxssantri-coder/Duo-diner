import { io, Socket } from 'socket.io-client';
import type {
  ActionAck,
  ClientToServerEvents,
  ConnectionStatus,
  GameEffectEvent,
  PlayerMovePayload,
  RoomAck,
  RoomSnapshot,
  ServerToClientEvents,
} from '../shared/protocol';
import { getServerBaseUrl } from './api';

const SESSION_KEY = 'duo_diner_session_v1';

export interface NetworkCallbacks {
  onStatus: (status: ConnectionStatus) => void;
  onRoomState: (snapshot: RoomSnapshot) => void;
  onPlayerMoved: (payload: {
    id: string;
    x: number;
    z: number;
    yaw: number;
    speedNorm: number;
  }) => void;
  onEffect: (event: GameEffectEvent) => void;
  onNotice: (message: string) => void;
  onRoomClosed: (reason: string) => void;
}

export class DinerNetworkClient {
  private socket: Socket<ServerToClientEvents, ClientToServerEvents> | null = null;
  private callbacks: NetworkCallbacks;
  private status: ConnectionStatus = 'offline';
  private roomCode: string | null = null;
  private playerId: string | null = null;
  private sessionToken: string | null = null;
  private lastMoveSentMs = 0;
  private lastSentMoving = false;
  private disposed = false;

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
    this.restorePersistedSession();
  }

  private persistSession(): void {
    try {
      if (this.roomCode && this.playerId && this.sessionToken) {
        const raw = JSON.stringify({
          roomCode: this.roomCode,
          playerId: this.playerId,
          sessionToken: this.sessionToken,
          savedAt: Date.now(),
        });
        window.sessionStorage.setItem(SESSION_KEY, raw);
        window.localStorage.setItem(SESSION_KEY, raw);
      } else {
        window.sessionStorage.removeItem(SESSION_KEY);
        window.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors in restricted WebViews
    }
  }

  private restorePersistedSession(): void {
    try {
      const raw =
        window.sessionStorage.getItem(SESSION_KEY) ??
        window.localStorage.getItem(SESSION_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as {
        roomCode?: string;
        playerId?: string;
        sessionToken?: string;
        savedAt?: number;
      };
      // Only honor sessions younger than 2 minutes (matching server disconnect grace window)
      if (
        parsed.roomCode &&
        parsed.playerId &&
        parsed.sessionToken &&
        typeof parsed.savedAt === 'number' &&
        Date.now() - parsed.savedAt < 115_000
      ) {
        this.roomCode = parsed.roomCode;
        this.playerId = parsed.playerId;
        this.sessionToken = parsed.sessionToken;
      } else {
        window.sessionStorage.removeItem(SESSION_KEY);
        window.localStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore malformed storage
    }
  }

  public hasPendingSession(): boolean {
    return Boolean(this.roomCode && this.playerId && this.sessionToken);
  }

  public tryResumeSession(): void {
    if (!this.hasPendingSession()) return;
    const socket = this.ensureSocket();
    if (!socket.connected) {
      socket.connect();
      return;
    }
    this.emitRejoin(socket);
  }

  public forceReconnect(): void {
    if (!this.roomCode || !this.playerId || !this.sessionToken) return;
    this.setStatus('reconnecting');
    const socket = this.ensureSocket();
    if (socket.connected) {
      this.emitRejoin(socket);
    } else {
      socket.connect();
    }
  }

  private emitRejoin(socket: Socket<ServerToClientEvents, ClientToServerEvents>): void {
    if (!this.roomCode || !this.playerId || !this.sessionToken) return;
    socket.emit(
      'room:rejoin',
      {
        code: this.roomCode,
        playerId: this.playerId,
        sessionToken: this.sessionToken,
      },
      (ack) => {
        if (this.disposed) return;
        if (ack.ok && ack.room) {
          this.persistSession();
          this.callbacks.onRoomState(ack.room);
          this.callbacks.onNotice('Reconnected to kitchen!');
        } else {
          this.clearSession();
          this.callbacks.onRoomClosed(ack.error ?? 'Session expired. Please rejoin.');
        }
      }
    );
  }

  public getStatus(): ConnectionStatus {
    return this.status;
  }

  public getLocalPlayerId(): string | null {
    return this.playerId;
  }

  public getRoomCode(): string | null {
    return this.roomCode;
  }

  private setStatus(next: ConnectionStatus): void {
    if (this.status === next) return;
    this.status = next;
    this.callbacks.onStatus(next);
  }

  private ensureSocket(): Socket<ServerToClientEvents, ClientToServerEvents> {
    if (this.socket) return this.socket;

    this.setStatus('connecting');
    const serverUrl = getServerBaseUrl();
    const socketOptions = {
      transports: ['websocket', 'polling'] as string[],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 4000,
      timeout: 12000,
    };
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = serverUrl
      ? io(serverUrl, socketOptions)
      : io(socketOptions);

    socket.on('connect', () => {
      if (this.disposed) return;
      this.setStatus('connected');

      // Automatic state recovery if we were already in a room (including after Android resume)
      if (this.roomCode && this.playerId && this.sessionToken) {
        this.emitRejoin(socket);
      }
    });

    socket.on('disconnect', () => {
      if (this.disposed) return;
      if (this.roomCode) {
        this.setStatus('reconnecting');
      } else {
        this.setStatus('offline');
      }
    });

    socket.io.on('reconnect_attempt', () => {
      if (this.disposed) return;
      if (this.roomCode) {
        this.setStatus('reconnecting');
      }
    });

    socket.on('connect_error', () => {
      if (this.disposed) return;
      this.setStatus(this.roomCode ? 'reconnecting' : 'error');
    });

    socket.on('room:state', (snapshot) => {
      if (this.disposed) return;
      this.callbacks.onRoomState(snapshot);
    });

    socket.on('player:moved', (payload) => {
      if (this.disposed) return;
      this.callbacks.onPlayerMoved(payload);
    });

    socket.on('game:effect', (event) => {
      if (this.disposed) return;
      this.callbacks.onEffect(event);
    });

    socket.on('room:notice', (payload) => {
      if (this.disposed) return;
      this.callbacks.onNotice(payload.message);
    });

    socket.on('room:closed', (payload) => {
      if (this.disposed) return;
      this.clearSession();
      this.callbacks.onRoomClosed(payload.reason);
    });

    this.socket = socket;
    return socket;
  }

  private waitForConnection(): Promise<Socket<ServerToClientEvents, ClientToServerEvents>> {
    const socket = this.ensureSocket();
    if (socket.connected) return Promise.resolve(socket);

    return new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        cleanup();
        reject(new Error('Could not reach game server. Check your connection.'));
      }, 9000);

      const onConnect = () => {
        cleanup();
        resolve(socket);
      };
      const onError = () => {
        // Keep waiting until timeout unless socket is permanently gone
      };
      const cleanup = () => {
        window.clearTimeout(timeout);
        socket.off('connect', onConnect);
        socket.off('connect_error', onError);
      };

      socket.on('connect', onConnect);
      socket.on('connect_error', onError);
    });
  }

  private clearSession(): void {
    this.roomCode = null;
    this.playerId = null;
    this.sessionToken = null;
    this.persistSession();
  }

  public async createRoom(playerName: string): Promise<RoomAck> {
    try {
      const socket = await this.waitForConnection();
      return await new Promise<RoomAck>((resolve) => {
        socket.emit('room:create', { playerName }, (ack) => {
          if (ack.ok && ack.room && ack.playerId && ack.sessionToken) {
            this.roomCode = ack.room.code;
            this.playerId = ack.playerId;
            this.sessionToken = ack.sessionToken;
            this.persistSession();
            this.callbacks.onRoomState(ack.room);
          }
          resolve(ack);
        });
      });
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Connection failed.',
      };
    }
  }

  public async joinRoom(code: string, playerName: string): Promise<RoomAck> {
    try {
      const socket = await this.waitForConnection();
      return await new Promise<RoomAck>((resolve) => {
        socket.emit('room:join', { code, playerName }, (ack) => {
          if (ack.ok && ack.room && ack.playerId && ack.sessionToken) {
            this.roomCode = ack.room.code;
            this.playerId = ack.playerId;
            this.sessionToken = ack.sessionToken;
            this.persistSession();
            this.callbacks.onRoomState(ack.room);
          }
          resolve(ack);
        });
      });
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Connection failed.',
      };
    }
  }

  public setReady(ready: boolean): Promise<ActionAck> {
    if (!this.socket || !this.roomCode) {
      return Promise.resolve({ ok: false, error: 'Not connected to a room.' });
    }
    return new Promise((resolve) => {
      this.socket!.emit('room:ready', { ready }, (ack) => {
        resolve(ack ?? { ok: true });
      });
    });
  }

  public startMatch(): Promise<ActionAck> {
    if (!this.socket || !this.roomCode) {
      return Promise.resolve({ ok: false, error: 'Not connected to a room.' });
    }
    return new Promise((resolve) => {
      this.socket!.emit('room:start', (ack) => {
        resolve(ack ?? { ok: true });
      });
    });
  }

  public startNextShift(): Promise<ActionAck> {
    if (!this.socket || !this.roomCode) {
      return Promise.resolve({ ok: false, error: 'Not connected to a room.' });
    }
    return new Promise((resolve) => {
      this.socket!.emit('room:next_shift', (ack) => {
        resolve(ack ?? { ok: true });
      });
    });
  }

  public buyUpgrade(upgradeId: import('../shared/recipes').UpgradeId): Promise<ActionAck> {
    if (!this.socket || !this.roomCode) {
      return Promise.resolve({ ok: false, error: 'Not connected to a room.' });
    }
    return new Promise((resolve) => {
      this.socket!.emit('upgrade:buy', { upgradeId }, (ack) => {
        resolve(ack ?? { ok: false });
      });
    });
  }

  public leaveRoom(): Promise<void> {
    return new Promise((resolve) => {
      if (!this.socket || !this.roomCode) {
        this.clearSession();
        resolve();
        return;
      }
      this.socket.emit('room:leave', () => {
        this.clearSession();
        resolve();
      });
    });
  }

  public sendMove(payload: PlayerMovePayload, nowMs: number): void {
    if (!this.socket?.connected || !this.roomCode) return;
    const isMoving = payload.speedNorm > 0.04;
    const stoppedJustNow = !isMoving && this.lastSentMoving;
    const minInterval = 55; // ~18 Hz max
    if (!stoppedJustNow && nowMs - this.lastMoveSentMs < minInterval) return;
    if (!isMoving && !stoppedJustNow) return;

    this.lastMoveSentMs = nowMs;
    this.lastSentMoving = isMoving;
    this.socket.emit('player:move', payload);
  }

  public interactStation(
    stationId: string,
    clientX: number,
    clientZ: number
  ): Promise<ActionAck> {
    if (!this.socket?.connected || !this.roomCode) {
      return Promise.resolve({ ok: false, error: 'Reconnecting...' });
    }
    return new Promise((resolve) => {
      this.socket!.emit('station:interact', { stationId, clientX, clientZ }, (ack) => {
        resolve(ack ?? { ok: false });
      });
    });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.clearSession();
  }
}
