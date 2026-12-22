import React from 'react';
import {
  Gauge,
  Music,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AudioSettings } from '../game/audio';
import { QualityTier } from '../game/types';

interface SettingsModalProps {
  audio: AudioSettings;
  quality: QualityTier;
  onMasterChange: (v: number) => void;
  onMusicChange: (v: number) => void;
  onSfxChange: (v: number) => void;
  onToggleMute: () => void;
  onQualityChange: (q: QualityTier) => void;
  onClose: () => void;
}

const QUALITY_OPTIONS: { id: QualityTier; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'high', label: 'High' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'low', label: 'Low' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  audio,
  quality,
  onMasterChange,
  onMusicChange,
  onSfxChange,
  onToggleMute,
  onQualityChange,
  onClose,
}) => {
  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#3f2b22]/45 p-3">
      <div
        className="game-panel flex max-h-[92vh] w-full max-w-[440px] flex-col gap-3 overflow-y-auto rounded-3xl p-4 sm:p-5"
        role="dialog"
        aria-modal="true"
        aria-label="Game Settings"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Settings className="h-6 w-6 text-[#f26c4f]" />
            <h2 className="font-display text-xl font-bold text-[#3f2b22]">
              Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="game-btn-secondary flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl"
          >
            <X className="h-5 w-5 text-[#4f362a]" />
          </button>
        </div>

        {/* Audio Section */}
        <div className="flex flex-col gap-2.5 rounded-2xl border-2 border-[#e5d2b8] bg-[#fffdf8] p-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-[#3f2b22]">
              <Music className="h-4 w-4 text-[#2e8767]" />
              Audio Mixer
            </span>
            <button
              type="button"
              onClick={onToggleMute}
              className={`${
                audio.muted ? 'game-btn-primary' : 'game-btn-secondary'
              } flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-extrabold`}
            >
              {audio.muted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5" />
                  Muted
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" />
                  Sound On
                </>
              )}
            </button>
          </div>

          <label className="flex flex-col gap-1 text-xs font-extrabold text-[#6c4c39]">
            <div className="flex items-center justify-between">
              <span>Master Volume</span>
              <span className="tabular-nums">{Math.round(audio.master * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(audio.master * 100)}
              onChange={(e) => onMasterChange(Number(e.target.value) / 100)}
              className="h-2.5 w-full cursor-pointer accent-[#f26c4f]"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs font-extrabold text-[#6c4c39]">
            <div className="flex items-center justify-between">
              <span>Music & Ambience</span>
              <span className="tabular-nums">{Math.round(audio.music * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(audio.music * 100)}
              onChange={(e) => onMusicChange(Number(e.target.value) / 100)}
              className="h-2.5 w-full cursor-pointer accent-[#49ba96]"
            />
          </label>

          <label className="flex flex-col gap-1 text-xs font-extrabold text-[#6c4c39]">
            <div className="flex items-center justify-between">
              <span>Sound Effects</span>
              <span className="tabular-nums">{Math.round(audio.sfx * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(audio.sfx * 100)}
              onChange={(e) => onSfxChange(Number(e.target.value) / 100)}
              className="h-2.5 w-full cursor-pointer accent-[#e09d24]"
            />
          </label>
        </div>

        {/* Graphics Quality Section */}
        <div className="flex flex-col gap-2 rounded-2xl border-2 border-[#e5d2b8] bg-[#fffdf8] p-3">
          <span className="inline-flex items-center gap-1.5 font-display text-sm font-bold text-[#3f2b22]">
            <Gauge className="h-4 w-4 text-[#f26c4f]" />
            Graphics Quality
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {QUALITY_OPTIONS.map((opt) => {
              const active = quality === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onQualityChange(opt.id)}
                  className={`${
                    active ? 'game-btn-mint' : 'game-btn-secondary'
                  } flex h-10 cursor-pointer items-center justify-center rounded-xl text-xs font-extrabold`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          <p className="text-[11px] font-bold text-[#8a684f]">
            Auto adapts pixel ratio, shadows & particles to keep Android gameplay smooth.
          </p>
        </div>
      </div>
    </div>
  );
};
