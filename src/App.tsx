import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { DuoDinerEngine } from './game/engine';
import { initNativeShell } from './game/native';
import {
  createDefaultUpgrades,
  GAME_CONSTANTS,
  HudSnapshot,
  QualityTier,
  UpgradeId,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  started: false,
  mode: 'menu',
  holding: null,
  prompt: null,
  cameraMode: 'follow',
  muted: false,
  audioSettings: {
    master: 0.85,
    music: 0.42,
    sfx: 0.9,
    muted: false,
  },
  qualityTier: 'auto',
  coins: 0,
  sessionCoins: 0,
  score: 0,
  servedCount: 0,
  failedCount: 0,
  satisfaction: 100,
  shiftTimeRemaining: GAME_CONSTANTS.SHIFT_DURATION_SEC,
  shiftDuration: GAME_CONSTANTS.SHIFT_DURATION_SEC,
  upgrades: createDefaultUpgrades(),
  bestScore: 0,
  customers: [],
  orders: [],
  activePlate: null,
  lastResults: null,
  interactionCount: 0,
  toastMessage: null,
  toastSeq: 0,
  webglError: null,
  connectionStatus: 'offline',
  room: null,
  localPlayerId: null,
  partnerName: null,
  partnerConnected: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DuoDinerEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [shopOpen, setShopOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const shopOpenRef = useRef(false);
  const settingsOpenRef = useRef(false);
  const modeRef = useRef(hud.mode);

  shopOpenRef.current = shopOpen;
  settingsOpenRef.current = settingsOpen;
  modeRef.current = hud.mode;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new DuoDinerEngine(container, (snapshot) => {
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.tryResumeSession();

    let cleanupNative: (() => void) | undefined;
    void initNativeShell({
      onPause: () => engine.onAppPause(),
      onResume: () => engine.onAppResume(),
      onBackButton: () => {
        if (settingsOpenRef.current) {
          setSettingsOpen(false);
          return true;
        }
        if (shopOpenRef.current) {
          setShopOpen(false);
          return true;
        }
        if (modeRef.current !== 'menu') {
          void engine.leaveCoopRoom();
          return true;
        }
        return false;
      },
    }).then((fn) => {
      cleanupNative = fn;
    });

    return () => {
      cleanupNative?.();
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleOpenShop = useCallback(() => {
    engineRef.current?.playUiTap();
    setSettingsOpen(false);
    setShopOpen(true);
  }, []);

  const handleCloseShop = useCallback(() => {
    engineRef.current?.playUiTap();
    setShopOpen(false);
  }, []);

  const handleOpenSettings = useCallback(() => {
    engineRef.current?.playUiTap();
    setShopOpen(false);
    setSettingsOpen(true);
  }, []);

  const handleCloseSettings = useCallback(() => {
    engineRef.current?.playUiTap();
    setSettingsOpen(false);
  }, []);

  const handleMasterVolume = useCallback((v: number) => {
    engineRef.current?.setMasterVolume(v);
  }, []);

  const handleMusicVolume = useCallback((v: number) => {
    engineRef.current?.setMusicVolume(v);
  }, []);

  const handleSfxVolume = useCallback((v: number) => {
    engineRef.current?.setSfxVolume(v);
  }, []);

  const handleQualityChange = useCallback((q: QualityTier) => {
    engineRef.current?.playUiTap();
    engineRef.current?.setQualityTier(q);
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.playUiTap();
    setShopOpen(false);
    setSettingsOpen(false);
    engineRef.current?.startSoloGame();
  }, []);

  const handleNextShift = useCallback(async () => {
    engineRef.current?.playUiTap();
    setShopOpen(false);
    setSettingsOpen(false);
    if (!engineRef.current) return { ok: false, error: 'Game engine not ready.' };
    return engineRef.current.startNextShift();
  }, []);

  const handleBuyUpgrade = useCallback(async (upgradeId: UpgradeId) => {
    engineRef.current?.playUiTap();
    if (!engineRef.current) return { ok: false, error: 'Game engine not ready.' };
    return engineRef.current.buyUpgrade(upgradeId);
  }, []);

  const handleCreateRoom = useCallback(async (playerName: string) => {
    engineRef.current?.playUiTap();
    if (!engineRef.current) return { ok: false, error: 'Game engine not ready.' };
    return engineRef.current.createCoopRoom(playerName);
  }, []);

  const handleJoinRoom = useCallback(async (code: string, playerName: string) => {
    engineRef.current?.playUiTap();
    if (!engineRef.current) return { ok: false, error: 'Game engine not ready.' };
    return engineRef.current.joinCoopRoom(code, playerName);
  }, []);

  const handleToggleReady = useCallback(async (ready: boolean) => {
    engineRef.current?.playUiTap();
    if (!engineRef.current) return { ok: false, error: 'Game engine not ready.' };
    return engineRef.current.setCoopReady(ready);
  }, []);

  const handleStartCoop = useCallback(async () => {
    engineRef.current?.playUiTap();
    setShopOpen(false);
    setSettingsOpen(false);
    if (!engineRef.current) return { ok: false, error: 'Game engine not ready.' };
    return engineRef.current.startCoopMatch();
  }, []);

  const handleLeaveRoom = useCallback(async () => {
    engineRef.current?.playUiTap();
    setShopOpen(false);
    setSettingsOpen(false);
    await engineRef.current?.leaveCoopRoom();
  }, []);

  const handleJoystick = useCallback((x: number, y: number) => {
    engineRef.current?.setJoystick(x, y);
  }, []);

  const handleInteract = useCallback(() => {
    engineRef.current?.triggerInteract();
  }, []);

  const handleToggleCamera = useCallback(() => {
    engineRef.current?.playUiTap();
    engineRef.current?.toggleCameraMode();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleResetPosition = useCallback(() => {
    engineRef.current?.playUiTap();
    engineRef.current?.resetChefPosition();
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#faeedc]">
      {/* Dedicated empty container for isolated Three.js WebGL canvas */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Semantic DOM HUD & Multiplayer Lobby Overlay */}
      <GameHud
        hud={hud}
        shopOpen={shopOpen}
        settingsOpen={settingsOpen}
        onOpenShop={handleOpenShop}
        onCloseShop={handleCloseShop}
        onOpenSettings={handleOpenSettings}
        onCloseSettings={handleCloseSettings}
        onMasterVolume={handleMasterVolume}
        onMusicVolume={handleMusicVolume}
        onSfxVolume={handleSfxVolume}
        onQualityChange={handleQualityChange}
        onBuyUpgrade={handleBuyUpgrade}
        onStart={handleStart}
        onNextShift={handleNextShift}
        onCreateRoom={handleCreateRoom}
        onJoinRoom={handleJoinRoom}
        onToggleReady={handleToggleReady}
        onStartCoop={handleStartCoop}
        onLeaveRoom={handleLeaveRoom}
        onJoystick={handleJoystick}
        onInteract={handleInteract}
        onToggleCamera={handleToggleCamera}
        onToggleMute={handleToggleMute}
        onResetPosition={handleResetPosition}
      />
    </main>
  );
}
