import React, { useState } from 'react';
import {
  CheckCircle2,
  Coins,
  LogOut,
  Play,
  Smile,
  Star,
  Store,
  Trophy,
  XCircle,
} from 'lucide-react';
import { SessionSummary } from '../game/types';

interface SessionResultsProps {
  summary: SessionSummary;
  walletCoins: number;
  isCoop: boolean;
  isHost: boolean;
  onOpenShop: () => void;
  onNextShift: () => Promise<{ ok: boolean; error?: string }>;
  onLeave: () => Promise<void>;
}

export const SessionResults: React.FC<SessionResultsProps> = ({
  summary,
  walletCoins,
  isCoop,
  isHost,
  onOpenShop,
  onNextShift,
  onLeave,
}) => {
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const canStartNext = !isCoop || isHost;

  return (
    <div className="pointer-events-auto flex flex-1 items-center justify-center p-2">
      <div
        className="game-panel flex max-h-[92vh] w-full max-w-[500px] flex-col gap-3 overflow-y-auto rounded-3xl p-4 sm:p-5"
        role="dialog"
        aria-modal="true"
        aria-label="Shift Results"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="h-7 w-7 text-[#e09d24]" />
            <div>
              <h2 className="font-display text-2xl font-bold leading-none text-[#3f2b22]">
                Shift Complete!
              </h2>
              <p className="mt-0.5 text-[11px] font-extrabold tracking-wide text-[#8a684f] uppercase">
                {isCoop ? 'Co-op Diner Summary' : 'Solo Shift Summary'}
              </p>
            </div>
          </div>

          <div className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#f5e7d2] px-3 text-sm font-extrabold tabular-nums text-[#3f2b22]">
            <Coins className="h-4 w-4 text-[#d99a26]" />
            {walletCoins}
          </div>
        </div>

        {/* Stat Grid */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          <div className="rounded-2xl border-2 border-[#e5d2b8] bg-[#fffdf8] p-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold text-[#2e8767]">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Served
            </div>
            <div className="font-display text-2xl font-bold tabular-nums text-[#3f2b22]">
              {summary.servedCount}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-[#e5d2b8] bg-[#fffdf8] p-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold text-[#c04f46]">
              <XCircle className="h-3.5 w-3.5" />
              Missed
            </div>
            <div className="font-display text-2xl font-bold tabular-nums text-[#3f2b22]">
              {summary.failedCount}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-[#e5d2b8] bg-[#fffdf8] p-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold text-[#b57a18]">
              <Coins className="h-3.5 w-3.5" />
              Earned
            </div>
            <div className="font-display text-2xl font-bold tabular-nums text-[#3f2b22]">
              +{summary.sessionCoins}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-[#e5d2b8] bg-[#fffdf8] p-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold text-[#2e8767]">
              <Smile className="h-3.5 w-3.5" />
              Satisfaction
            </div>
            <div className="font-display text-2xl font-bold tabular-nums text-[#3f2b22]">
              {summary.satisfaction}%
            </div>
          </div>

          <div className="rounded-2xl border-2 border-[#e5d2b8] bg-[#fffdf8] p-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold text-[#f26c4f]">
              <Star className="h-3.5 w-3.5" />
              Score
            </div>
            <div className="font-display text-2xl font-bold tabular-nums text-[#3f2b22]">
              {summary.sessionScore}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-[#e5d2b8] bg-[#fffdf8] p-2.5 text-center">
            <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold text-[#8a684f]">
              <Trophy className="h-3.5 w-3.5 text-[#d99a26]" />
              Best Score
            </div>
            <div className="font-display text-2xl font-bold tabular-nums text-[#3f2b22]">
              {summary.bestScore}
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-[#fbe2d9] px-3 py-1.5 text-center text-xs font-extrabold text-[#9b3f2e]">
            {errorMsg}
          </div>
        )}

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={() => void onLeave()}
            className="game-btn-secondary flex h-12 cursor-pointer items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold"
          >
            <LogOut className="h-4 w-4 text-[#f26c4f]" />
            {isCoop ? 'Leave Room' : 'Menu'}
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenShop}
              className="game-btn-mint flex h-12 cursor-pointer items-center gap-1.5 rounded-2xl px-4 font-display text-sm font-bold"
            >
              <Store className="h-4 w-4" />
              Upgrades
            </button>

            {canStartNext ? (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setErrorMsg(null);
                  setBusy(true);
                  const res = await onNextShift();
                  setBusy(false);
                  if (!res.ok && res.error) setErrorMsg(res.error);
                }}
                className="game-btn-primary flex h-12 cursor-pointer items-center gap-1.5 rounded-2xl px-5 font-display text-sm font-bold disabled:opacity-60"
              >
                <Play className="h-4 w-4 fill-current" />
                {busy ? 'Starting...' : 'Next Shift'}
              </button>
            ) : (
              <span className="rounded-xl bg-[#f5e7d2] px-3 py-2 text-xs font-extrabold text-[#6c4c39]">
                Waiting for host...
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
