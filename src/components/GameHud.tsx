import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  Check,
  ChefHat,
  Clock,
  Coins,
  Droplets,
  Flame,
  Hand,
  LogOut,
  RotateCcw,
  Settings,
  Smile,
  Star,
  Trash2,
  Utensils,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  FOOD_META,
  getItemDisplayLabel,
  HudSnapshot,
  QualityTier,
  RECIPES,
  UpgradeId,
} from '../game/types';
import { MultiplayerLobby } from './MultiplayerLobby';
import { SessionResults } from './SessionResults';
import { SettingsModal } from './SettingsModal';
import { TouchJoystick } from './TouchJoystick';
import { UpgradeShop } from './UpgradeShop';

interface GameHudProps {
  hud: HudSnapshot;
  shopOpen: boolean;
  settingsOpen: boolean;
  onOpenShop: () => void;
  onCloseShop: () => void;
  onOpenSettings: () => void;
  onCloseSettings: () => void;
  onMasterVolume: (v: number) => void;
  onMusicVolume: (v: number) => void;
  onSfxVolume: (v: number) => void;
  onQualityChange: (q: QualityTier) => void;
  onBuyUpgrade: (upgradeId: UpgradeId) => Promise<{ ok: boolean; error?: string; toast?: string }>;
  onStart: () => void;
  onNextShift: () => Promise<{ ok: boolean; error?: string }>;
  onCreateRoom: (playerName: string) => Promise<{ ok: boolean; error?: string }>;
  onJoinRoom: (code: string, playerName: string) => Promise<{ ok: boolean; error?: string }>;
  onToggleReady: (ready: boolean) => Promise<{ ok: boolean; error?: string }>;
  onStartCoop: () => Promise<{ ok: boolean; error?: string }>;
  onLeaveRoom: () => Promise<void>;
  onJoystick: (x: number, y: number) => void;
  onInteract: () => void;
  onToggleCamera: () => void;
  onToggleMute: () => void;
  onResetPosition: () => void;
}

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  shopOpen,
  settingsOpen,
  onOpenShop,
  onCloseShop,
  onOpenSettings,
  onCloseSettings,
  onMasterVolume,
  onMusicVolume,
  onSfxVolume,
  onQualityChange,
  onBuyUpgrade,
  onStart,
  onNextShift,
  onCreateRoom,
  onJoinRoom,
  onToggleReady,
  onStartCoop,
  onLeaveRoom,
  onJoystick,
  onInteract,
  onToggleCamera,
  onToggleMute,
  onResetPosition,
}) => {
  const [visibleToast, setVisibleToast] = useState<string | null>(null);
  const lastInteractMsRef = useRef(0);

  const fireInteract = () => {
    const now = performance.now();
    if (now - lastInteractMsRef.current < 140) return;
    lastInteractMsRef.current = now;
    onInteract();
  };

  useEffect(() => {
    if (!hud.toastMessage || hud.toastSeq === 0) return;
    setVisibleToast(hud.toastMessage);
    const id = window.setTimeout(() => {
      setVisibleToast(null);
    }, 2500);
    return () => window.clearTimeout(id);
  }, [hud.toastMessage, hud.toastSeq]);

  const holdingLabel = getItemDisplayLabel(hud.holding);
  const holdingAccent = hud.holding ? FOOD_META[hud.holding.id].accent : '#d6c1a7';
  const prompt = hud.prompt;

  const actionIcon = () => {
    if (!prompt) return <Hand className="h-6 w-6" />;
    const label = prompt.actionLabel.toLowerCase();
    if (label.includes('serve') || label.includes('bell')) return <Bell className="h-6 w-6" />;
    if (label.includes('grill')) return <Flame className="h-6 w-6" />;
    if (label.includes('rinse') || label.includes('water')) return <Droplets className="h-6 w-6" />;
    if (label.includes('discard') || label.includes('bin')) return <Trash2 className="h-6 w-6" />;
    if (label.includes('chop')) return <Utensils className="h-6 w-6" />;
    return <Hand className="h-6 w-6" />;
  };

  const actionBtnClass = !prompt
    ? 'game-btn-disabled cursor-default'
    : prompt.tone === 'mint'
      ? 'game-btn-mint cursor-pointer'
      : prompt.tone === 'primary'
        ? 'game-btn-primary cursor-pointer'
        : 'game-btn-secondary cursor-pointer';

  const activePlate = hud.activePlate;
  const burgerDoneMap: Record<string, boolean> = {
    Bun: Boolean(activePlate?.hasBun),
    Patty: Boolean(activePlate?.hasPatty),
    Lettuce: Boolean(activePlate?.hasLettuce),
    Tomato: Boolean(activePlate?.hasTomato),
  };

  const isCoop = hud.mode === 'coop' || (hud.mode === 'results' && hud.room !== null);
  const localMe = hud.room?.players.find((p) => p.id === hud.localPlayerId) ?? null;
  const isHost = Boolean(localMe?.isHost);
  const timerLow = hud.shiftTimeRemaining <= 30;

  return (
    <div
      className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between"
      style={{
        paddingTop: 'max(10px, env(safe-area-inset-top))',
        paddingRight: 'max(14px, env(safe-area-inset-right))',
        paddingBottom: 'max(10px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(14px, env(safe-area-inset-left))',
      }}
    >
      {hud.webglError && (
        <div className="pointer-events-auto mx-auto rounded-2xl bg-[#3f2b22] px-4 py-2 text-sm font-bold text-[#fff5e6]">
          {hud.webglError}
        </div>
      )}

      {/* MENU & MULTIPLAYER LOBBY OVERLAY */}
      {!hud.started && hud.mode !== 'results' && (
        <MultiplayerLobby
          mode={hud.mode === 'lobby' ? 'lobby' : 'menu'}
          room={hud.room}
          coins={hud.coins}
          localPlayerId={hud.localPlayerId}
          connectionStatus={hud.connectionStatus}
          onPlaySolo={onStart}
          onOpenShop={onOpenShop}
          onOpenSettings={onOpenSettings}
          onCreateRoom={onCreateRoom}
          onJoinRoom={onJoinRoom}
          onToggleReady={onToggleReady}
          onStartCoop={onStartCoop}
          onLeaveRoom={onLeaveRoom}
        />
      )}

      {/* SHIFT RESULTS SUMMARY OVERLAY */}
      {!hud.started && hud.mode === 'results' && hud.lastResults && (
        <SessionResults
          summary={hud.lastResults}
          walletCoins={hud.coins}
          isCoop={isCoop}
          isHost={isHost}
          onOpenShop={onOpenShop}
          onNextShift={onNextShift}
          onLeave={onLeaveRoom}
        />
      )}

      {/* UPGRADE SHOP MODAL */}
      {shopOpen && (
        <UpgradeShop
          coins={hud.coins}
          upgrades={hud.upgrades}
          onBuy={onBuyUpgrade}
          onClose={onCloseShop}
        />
      )}

      {/* AUDIO & GRAPHICS SETTINGS MODAL */}
      {settingsOpen && (
        <SettingsModal
          audio={hud.audioSettings}
          quality={hud.qualityTier}
          onMasterChange={onMasterVolume}
          onMusicChange={onMusicVolume}
          onSfxChange={onSfxVolume}
          onToggleMute={onToggleMute}
          onQualityChange={onQualityChange}
          onClose={onCloseSettings}
        />
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {hud.started && (
        <>
          {/* TOP BAR */}
          <div className="flex items-start justify-between gap-2">
            {/* Top-left Brand, Room Code, Held Item, Coins & Score */}
            <div className="game-panel pointer-events-auto flex flex-col gap-1 rounded-2xl px-3 py-2 sm:flex-row sm:items-center sm:gap-3.5 sm:px-3.5">
              <div className="flex items-center gap-2">
                <ChefHat className="h-5 w-5 shrink-0 text-[#f26c4f]" />
                <div className="flex flex-col leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="font-display text-sm font-bold text-[#3f2b22] whitespace-nowrap">
                      {isCoop && hud.room ? hud.room.code : 'DUO DINER'}
                    </span>
                    {isCoop && (
                      <span
                        className="inline-flex items-center"
                        title={
                          hud.connectionStatus === 'connected'
                            ? 'Online'
                            : 'Reconnecting...'
                        }
                      >
                        {hud.connectionStatus === 'connected' ? (
                          <Wifi className="h-3.5 w-3.5 text-[#2e8767]" />
                        ) : (
                          <WifiOff className="h-3.5 w-3.5 text-[#c04f46]" />
                        )}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#7a5842] whitespace-nowrap">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: holdingAccent }}
                      aria-hidden="true"
                    />
                    <span className="max-w-[140px] truncate">{holdingLabel}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2.5 border-t border-[#e7d6c0] pt-1 text-xs font-extrabold tabular-nums text-[#4f362a] sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3">
                <span
                  className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-0.5 ${
                    timerLow ? 'bg-[#fbe2d9] text-[#b43b30]' : 'bg-[#f4e5cf] text-[#4f362a]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {formatTimer(hud.shiftTimeRemaining)}
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Coins className="h-3.5 w-3.5 text-[#d99a26]" />
                  {hud.coins}
                </span>
                <span className="inline-flex items-center gap-1 whitespace-nowrap">
                  <Star className="h-3.5 w-3.5 text-[#f26c4f]" />
                  {hud.score}
                </span>
                <span className="hidden items-center gap-1 whitespace-nowrap text-[#2e8767] sm:inline-flex">
                  <Smile className="h-3.5 w-3.5" />
                  {hud.satisfaction}%
                </span>
              </div>
            </div>

            {/* Top-center Compact Multi-Recipe Order Queue */}
            <div className="hidden items-start gap-2 md:flex">
              {hud.orders.slice(0, 3).map((order) => {
                const recipe = RECIPES[order.recipeId];
                const ratio = Math.max(0, Math.min(1, order.timeRemaining / Math.max(1, order.maxTime)));
                const barColor =
                  ratio > 0.5 ? '#49ba96' : ratio > 0.25 ? '#f2a144' : '#e85349';
                return (
                  <div
                    key={order.id}
                    className="game-panel flex min-w-[158px] flex-col gap-1 rounded-2xl px-2.5 py-1.5"
                    style={{ borderTop: `3px solid ${recipe.accent}` }}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-extrabold text-[#3f2b22]">
                      <span className="font-display whitespace-nowrap">
                        {recipe.shortName}
                      </span>
                      <span className="tabular-nums text-[#b57a18] whitespace-nowrap">
                        +{order.rewardCoins}c
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e9d9c2]">
                      <div
                        className="h-full transition-all duration-300"
                        style={{ width: `${ratio * 100}%`, backgroundColor: barColor }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-0.5 text-[9.5px] font-extrabold text-[#6c4c39]">
                      {recipe.steps.map((s) => {
                        const done =
                          order.recipeId === 'classic_burger' && Boolean(burgerDoneMap[s.item]);
                        return (
                          <span
                            key={s.item}
                            className={`inline-flex items-center gap-0.5 whitespace-nowrap ${
                              done ? 'text-[#2e8767]' : 'text-[#7c5d49]'
                            }`}
                          >
                            {done ? (
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            ) : (
                              <span
                                className="inline-block h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: s.color }}
                                aria-hidden="true"
                              />
                            )}
                            {s.item}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {hud.orders.length > 3 && (
                <div className="game-panel rounded-xl px-2 py-1 text-xs font-extrabold text-[#6c4c39]">
                  +{hud.orders.length - 3}
                </div>
              )}
            </div>

            {/* Top-right Controls (48dp+ Android touch targets) */}
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                onClick={onToggleCamera}
                title="Toggle Camera View (C)"
                aria-label={`Switch camera to ${hud.cameraMode === 'follow' ? 'wide overview' : 'follow view'}`}
                className="game-btn-secondary flex h-12 min-w-[66px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-extrabold whitespace-nowrap"
              >
                <Camera className="h-4 w-4 text-[#f26c4f]" />
                <span>{hud.cameraMode === 'follow' ? '3/4' : 'Wide'}</span>
              </button>

              <button
                type="button"
                onClick={onResetPosition}
                title="Reset Chef Position (R)"
                aria-label="Reset chef position"
                className="game-btn-secondary flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl"
              >
                <RotateCcw className="h-4 w-4 text-[#4f362a]" />
              </button>

              <button
                type="button"
                onClick={onToggleMute}
                title={hud.muted ? 'Unmute Audio (M)' : 'Mute Audio (M)'}
                aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
                className="game-btn-secondary flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl"
              >
                {hud.muted ? (
                  <VolumeX className="h-4 w-4 text-[#967e6a]" />
                ) : (
                  <Volume2 className="h-4 w-4 text-[#4f362a]" />
                )}
              </button>

              <button
                type="button"
                onClick={onOpenSettings}
                title="Settings"
                aria-label="Open settings"
                className="game-btn-secondary flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl"
              >
                <Settings className="h-4 w-4 text-[#4f362a]" />
              </button>

              <button
                type="button"
                onClick={() => void onLeaveRoom()}
                title={isCoop ? 'Leave Co-op Room' : 'Back to Menu'}
                aria-label={isCoop ? 'Leave co-op room' : 'Back to menu'}
                className="game-btn-secondary flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl"
              >
                <LogOut className="h-4 w-4 text-[#f26c4f]" />
              </button>
            </div>
          </div>

          {/* Mobile Compact Order Ticket + Transient Toast */}
          <div className="mt-1 flex flex-col items-center gap-1">
            {hud.orders.length > 0 && (() => {
              const firstOrder = hud.orders[0];
              const recipe = RECIPES[firstOrder.recipeId];
              const ratio = Math.max(0, Math.min(1, firstOrder.timeRemaining / Math.max(1, firstOrder.maxTime)));
              return (
                <div className="game-panel flex w-full max-w-[296px] flex-col gap-1 rounded-xl px-2.5 py-1 md:hidden">
                  <div className="flex items-center justify-between text-[11px] font-extrabold text-[#3f2b22]">
                    <span className="font-display">
                      {recipe.name}
                      {hud.orders.length > 1 ? ` · +${hud.orders.length - 1}` : ''}
                    </span>
                    <span className="tabular-nums text-[#b57a18]">
                      +{firstOrder.rewardCoins}c
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e9d9c2]">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${ratio * 100}%`,
                        backgroundColor:
                          ratio > 0.5 ? '#49ba96' : ratio > 0.25 ? '#f2a144' : '#e85349',
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[10px] font-extrabold">
                    {recipe.steps.map((s) => {
                      const done =
                        firstOrder.recipeId === 'classic_burger' && Boolean(burgerDoneMap[s.item]);
                      return (
                        <span
                          key={s.item}
                          className={`inline-flex items-center gap-0.5 ${
                            done ? 'text-[#2e8767]' : 'text-[#7c5d49]'
                          }`}
                        >
                          {done ? <Check className="h-2.5 w-2.5 stroke-[3]" /> : null}
                          {s.item}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            {isCoop && hud.connectionStatus === 'reconnecting' && (
              <div
                className="rounded-xl bg-[#fbe2d9] px-3.5 py-1 text-xs font-extrabold text-[#9b3f2e] shadow-sm"
                role="alert"
              >
                Connection lost — reconnecting to room {hud.room?.code}...
              </div>
            )}

            {isCoop &&
              hud.connectionStatus === 'connected' &&
              hud.partnerName &&
              !hud.partnerConnected && (
                <div
                  className="rounded-xl bg-[#fff0d4] px-3.5 py-1 text-xs font-extrabold text-[#8a5722] shadow-sm"
                  role="status"
                >
                  {hud.partnerName} disconnected — waiting to reconnect...
                </div>
              )}

            {visibleToast && (
              <div
                className="game-panel rounded-xl px-3.5 py-1 text-xs font-bold text-[#3f2b22] sm:text-sm"
                role="status"
                aria-live="polite"
              >
                {visibleToast}
              </div>
            )}
          </div>

          {/* BOTTOM CONTROLS */}
          <div className="flex items-end justify-between gap-4 pb-1 sm:pb-2">
            <TouchJoystick onChange={onJoystick} />

            <div className="hidden items-center gap-2 rounded-xl bg-[#fffaf0]/85 px-3 py-1 text-xs font-bold text-[#6c4c39] md:flex">
              <span>WASD move</span>
              <span aria-hidden="true">·</span>
              <span>E / Space act</span>
              <span aria-hidden="true">·</span>
              <span>Drag / Q-Z rotate</span>
              <span aria-hidden="true">·</span>
              <span>C view</span>
            </div>

            <div className="pointer-events-auto flex flex-col items-end gap-1.5">
              {prompt && (
                <span className="rounded-lg bg-[#fffaf0]/95 px-2.5 py-0.5 text-[11px] font-extrabold text-[#6e4c36] shadow-sm whitespace-nowrap">
                  {prompt.stationLabel}
                </span>
              )}
              <button
                type="button"
                onPointerDown={(e) => {
                  if (!prompt) return;
                  if (e.pointerType !== 'mouse' || e.button === 0) {
                    e.preventDefault();
                    fireInteract();
                  }
                }}
                onClick={() => {
                  if (!prompt) return;
                  fireInteract();
                }}
                disabled={!prompt}
                className={`${actionBtnClass} flex h-[104px] min-w-[122px] touch-none flex-col items-center justify-center gap-1 rounded-3xl px-4 text-center sm:h-[110px] sm:min-w-[132px]`}
              >
                {actionIcon()}
                <span className="font-display text-sm font-bold leading-tight whitespace-nowrap">
                  {prompt ? prompt.actionLabel : 'Action'}
                </span>
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
