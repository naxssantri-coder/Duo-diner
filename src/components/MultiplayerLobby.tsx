import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChefHat,
  Coins,
  Copy,
  Crown,
  LogOut,
  Play,
  Settings,
  Store,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ConnectionStatus, RoomSnapshot, ROOM_CODE_REGEX } from '../game/types';

interface MultiplayerLobbyProps {
  mode: 'menu' | 'lobby';
  room: RoomSnapshot | null;
  coins: number;
  localPlayerId: string | null;
  connectionStatus: ConnectionStatus;
  onPlaySolo: () => void;
  onOpenShop: () => void;
  onOpenSettings: () => void;
  onCreateRoom: (playerName: string) => Promise<{ ok: boolean; error?: string }>;
  onJoinRoom: (code: string, playerName: string) => Promise<{ ok: boolean; error?: string }>;
  onToggleReady: (ready: boolean) => Promise<{ ok: boolean; error?: string }>;
  onStartCoop: () => Promise<{ ok: boolean; error?: string }>;
  onLeaveRoom: () => Promise<void>;
}

export const MultiplayerLobby: React.FC<MultiplayerLobbyProps> = ({
  mode,
  room,
  coins,
  localPlayerId,
  connectionStatus,
  onPlaySolo,
  onOpenShop,
  onOpenSettings,
  onCreateRoom,
  onJoinRoom,
  onToggleReady,
  onStartCoop,
  onLeaveRoom,
}) => {
  const [subView, setSubView] = useState<'main' | 'create' | 'join'>('main');
  const [playerName, setPlayerName] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    const name = playerName.trim() || 'Chef Mochi';
    const res = await onCreateRoom(name);
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not create room.');
    } else {
      setSubView('main');
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanCode = roomCodeInput.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (!ROOM_CODE_REGEX.test(cleanCode)) {
      setErrorMsg('Enter a valid 6-character code (letters & numbers).');
      return;
    }
    setBusy(true);
    const name = playerName.trim() || 'Chef Matcha';
    const res = await onJoinRoom(cleanCode, name);
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Could not join room.');
    } else {
      setSubView('main');
    }
  };

  const handleCopyCode = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in some mobile iframes; user can still read/copy the code.
    }
  };

  // --- WAITING LOBBY ---
  if (mode === 'lobby' && room) {
    const me = room.players.find((p) => p.id === localPlayerId) ?? room.players[0] ?? null;
    const hostPlayer = room.players.find((p) => p.slot === 0) ?? null;
    const guestPlayer = room.players.find((p) => p.slot === 1) ?? null;
    const allReady =
      room.players.length === 2 && room.players.every((p) => p.connected && p.ready);
    const isHost = Boolean(me?.isHost);

    const renderSlotCard = (
      slotIdx: 0 | 1,
      player: typeof hostPlayer
    ) => {
      const accent = slotIdx === 0 ? '#f26c4f' : '#33a382';
      const defaultRole = slotIdx === 0 ? 'Chef Mochi' : 'Chef Matcha';
      return (
        <div
          key={slotIdx}
          className="flex flex-1 flex-col justify-between gap-2 rounded-2xl border-2 bg-[#fffdf8] px-3.5 py-2.5"
          style={{ borderColor: player ? accent : '#e4d3bc' }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white"
                style={{ backgroundColor: player ? accent : '#d8c5ae' }}
              >
                <ChefHat className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-1 font-display text-sm font-bold text-[#3f2b22]">
                  <span className="truncate">{player ? player.name : 'Waiting...'}</span>
                  {player?.isHost && (
                    <Crown className="h-3.5 w-3.5 shrink-0 text-[#e09d24]" aria-label="Host" />
                  )}
                </div>
                <div className="text-[11px] font-bold text-[#8a684f]">
                  {player ? (player.id === localPlayerId ? 'You' : defaultRole) : 'Open slot'}
                </div>
              </div>
            </div>
            {player && (
              <span
                className="inline-flex shrink-0 items-center gap-1 text-[11px] font-extrabold"
                style={{ color: player.connected ? '#2e8767' : '#c04f46' }}
              >
                {player.connected ? (
                  <Wifi className="h-3.5 w-3.5" />
                ) : (
                  <WifiOff className="h-3.5 w-3.5" />
                )}
                {player.connected ? 'Online' : 'Offline'}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between text-xs font-extrabold">
            <span className="text-[#8a684f]">Status</span>
            {player ? (
              player.ready ? (
                <span className="inline-flex items-center gap-1 text-[#2e8767]">
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                  Ready
                </span>
              ) : (
                <span className="text-[#b07b48]">Not Ready</span>
              )
            ) : (
              <span className="text-[#b5a08b]">Share code</span>
            )}
          </div>
        </div>
      );
    };

    return (
      <>
        <div className="flex items-start justify-between gap-2">
          <div className="game-panel pointer-events-auto inline-flex items-center gap-2 rounded-2xl px-4 py-2">
            <ChefHat className="h-5 w-5 text-[#f26c4f]" />
            <span className="font-display text-lg font-bold text-[#3f2b22]">CO-OP LOBBY</span>
          </div>

          <div className="pointer-events-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenShop}
              className="game-btn-secondary flex h-12 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold whitespace-nowrap tabular-nums"
            >
              <Store className="h-4 w-4 text-[#2e8767]" />
              <Coins className="h-3.5 w-3.5 text-[#d99a26]" />
              {coins}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open settings"
              title="Settings"
              className="game-btn-secondary flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl"
            >
              <Settings className="h-4 w-4 text-[#4f362a]" />
            </button>
            <button
              type="button"
              onClick={() => void onLeaveRoom()}
              className="game-btn-secondary flex h-12 cursor-pointer items-center gap-1.5 rounded-xl px-4 text-xs font-extrabold whitespace-nowrap"
            >
              <LogOut className="h-4 w-4 text-[#f26c4f]" />
              Leave
            </button>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center py-2">
          <div className="game-panel pointer-events-auto flex w-full max-w-[520px] flex-col gap-3 rounded-3xl p-4 sm:p-5">
            {/* Room Code Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#f5e7d2] px-4 py-2.5">
              <div>
                <div className="text-[11px] font-extrabold tracking-wider text-[#8a684f] uppercase">
                  Room Code
                </div>
                <div className="font-display text-2xl font-bold tracking-[0.22em] text-[#3f2b22] select-all sm:text-3xl">
                  {room.code}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="game-btn-secondary flex h-11 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold"
              >
                {copied ? <Check className="h-4 w-4 text-[#2e8767]" /> : <Copy className="h-4 w-4" />}
                {copied ? 'Copied' : 'Copy Code'}
              </button>
            </div>

            {connectionStatus === 'reconnecting' && (
              <div className="rounded-xl bg-[#fbe2d9] px-3 py-1.5 text-center text-xs font-extrabold text-[#9b3f2e]">
                Reconnecting to kitchen server...
              </div>
            )}

            {/* Two-Chef Presence Cards */}
            <div className="flex flex-col gap-2.5 sm:flex-row">
              {renderSlotCard(0, hostPlayer)}
              {renderSlotCard(1, guestPlayer)}
            </div>

            {errorMsg && (
              <div className="rounded-xl bg-[#fbe2d9] px-3 py-1.5 text-center text-xs font-extrabold text-[#9b3f2e]">
                {errorMsg}
              </div>
            )}

            {/* Ready / Start Controls */}
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              {me && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setErrorMsg(null);
                    setBusy(true);
                    const res = await onToggleReady(!me.ready);
                    setBusy(false);
                    if (!res.ok && res.error) setErrorMsg(res.error);
                  }}
                  className={`${
                    me.ready ? 'game-btn-secondary' : 'game-btn-mint'
                  } flex h-12 min-w-[132px] cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 font-display text-base font-bold`}
                >
                  <Check className="h-5 w-5" />
                  {me.ready ? 'Cancel Ready' : 'Ready Up'}
                </button>
              )}

              {isHost && (
                <button
                  type="button"
                  disabled={busy || !allReady}
                  onClick={async () => {
                    setErrorMsg(null);
                    setBusy(true);
                    const res = await onStartCoop();
                    setBusy(false);
                    if (!res.ok && res.error) setErrorMsg(res.error);
                  }}
                  className={`${
                    allReady ? 'game-btn-primary cursor-pointer' : 'game-btn-disabled cursor-not-allowed'
                  } flex h-12 min-w-[152px] items-center justify-center gap-2 rounded-2xl px-6 font-display text-base font-bold`}
                >
                  <Play className="h-5 w-5 fill-current" />
                  Start Cooking
                </button>
              )}
            </div>

            {!allReady && (
              <p className="text-center text-[11px] font-bold text-[#8a684f]">
                {room.players.length < 2
                  ? 'Ask your partner to tap Join Room and enter the 6-character code.'
                  : isHost
                    ? 'Both chefs need to tap Ready Up before starting.'
                    : 'Waiting for the host to start cooking once both chefs are ready.'}
              </p>
            )}
          </div>
        </div>

        <div className="h-2" />
      </>
    );
  }

  // --- MAIN MENU OVERLAY ---
  return (
    <>
      <div className="relative flex flex-col items-center pt-1 text-center sm:pt-3">
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Open settings"
          title="Audio & Graphics Settings"
          className="game-btn-secondary pointer-events-auto absolute top-1 right-0 flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl sm:top-3"
        >
          <Settings className="h-5 w-5 text-[#4f362a]" />
        </button>
        <div className="game-panel pointer-events-auto inline-flex flex-col items-center rounded-3xl px-7 py-3 sm:px-9 sm:py-3.5">
          <div className="flex items-center gap-2.5">
            <ChefHat className="h-7 w-7 text-[#f26c4f] sm:h-8 sm:w-8" />
            <h1 className="font-display text-3xl font-bold tracking-tight text-[#3f2b22] sm:text-5xl">
              DUO DINER
            </h1>
          </div>
          <p className="mt-0.5 text-xs font-extrabold tracking-[0.14em] text-[#9e6c45] uppercase sm:text-sm">
            Cook together. Grow together.
          </p>
        </div>
      </div>

      <div className="flex flex-col items-center gap-2.5 pb-3 sm:pb-5">
        {subView === 'main' && (
          <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onPlaySolo}
              className="game-btn-secondary inline-flex h-14 cursor-pointer items-center gap-2 rounded-2xl px-6 font-display text-lg font-bold"
            >
              <Play className="h-5 w-5 fill-current text-[#f26c4f]" />
              Play Solo
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setSubView('create');
              }}
              className="game-btn-primary inline-flex h-14 cursor-pointer items-center gap-2 rounded-2xl px-7 font-display text-lg font-bold"
            >
              <Users className="h-5 w-5" />
              Create Room
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setSubView('join');
              }}
              className="game-btn-mint inline-flex h-14 cursor-pointer items-center gap-2 rounded-2xl px-6 font-display text-lg font-bold"
            >
              <ChefHat className="h-5 w-5" />
              Join Room
            </button>
            <button
              type="button"
              onClick={onOpenShop}
              className="game-btn-secondary inline-flex h-14 cursor-pointer items-center gap-2 rounded-2xl px-5 font-display text-base font-bold tabular-nums"
            >
              <Store className="h-5 w-5 text-[#2e8767]" />
              Upgrades
              <span className="inline-flex items-center gap-1 rounded-lg bg-[#f5e7d2] px-2 py-0.5 text-xs font-extrabold text-[#3f2b22]">
                <Coins className="h-3.5 w-3.5 text-[#d99a26]" />
                {coins}
              </span>
            </button>
          </div>
        )}

        {(subView === 'create' || subView === 'join') && (
          <form
            onSubmit={(e) => {
              if (subView === 'create') void handleCreateSubmit(e);
              else void handleJoinSubmit(e);
            }}
            className="game-panel pointer-events-auto flex w-full max-w-[390px] flex-col gap-2.5 rounded-3xl p-4"
          >
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setSubView('main');
                }}
                className="game-btn-secondary inline-flex h-10 cursor-pointer items-center gap-1 rounded-xl px-3 text-xs font-extrabold"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <span className="font-display text-base font-bold text-[#3f2b22]">
                {subView === 'create' ? 'Create Co-op Room' : 'Join Co-op Room'}
              </span>
              <div className="w-[62px]" />
            </div>

            <label className="flex flex-col gap-1 text-left text-xs font-extrabold text-[#6c4c39]">
              Chef Name
              <input
                type="text"
                maxLength={14}
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                placeholder={subView === 'create' ? 'Chef Mochi' : 'Chef Matcha'}
                className="h-11 rounded-xl border-2 border-[#e3d1b7] bg-[#fffdf9] px-3 text-sm font-bold text-[#3f2b22] outline-none focus:border-[#f26c4f]"
              />
            </label>

            {subView === 'join' && (
              <label className="flex flex-col gap-1 text-left text-xs font-extrabold text-[#6c4c39]">
                6-Character Room Code
                <input
                  type="text"
                  maxLength={6}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  spellCheck={false}
                  value={roomCodeInput}
                  onChange={(e) =>
                    setRoomCodeInput(
                      e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g, '').slice(0, 6)
                    )
                  }
                  placeholder="ABC234"
                  className="h-11 rounded-xl border-2 border-[#e3d1b7] bg-[#fffdf9] px-3 font-display text-lg font-bold tracking-[0.22em] text-[#3f2b22] uppercase outline-none focus:border-[#33a382]"
                />
              </label>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-[#fbe2d9] px-3 py-1.5 text-center text-xs font-extrabold text-[#9b3f2e]">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className={`${
                subView === 'create' ? 'game-btn-primary' : 'game-btn-mint'
              } flex h-12 cursor-pointer items-center justify-center gap-2 rounded-2xl font-display text-base font-bold disabled:opacity-60`}
            >
              {busy
                ? 'Connecting...'
                : subView === 'create'
                  ? 'Open Kitchen Room'
                  : 'Join Kitchen'}
            </button>
          </form>
        )}
      </div>
    </>
  );
};
