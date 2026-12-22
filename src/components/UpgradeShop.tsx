import React, { useState } from 'react';
import {
  Check,
  Coins,
  Flame,
  Heart,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import {
  getUpgradeCost,
  UPGRADE_DEFS,
  UpgradeCategory,
  UpgradeId,
  UpgradeLevels,
} from '../game/types';

interface UpgradeShopProps {
  coins: number;
  upgrades: UpgradeLevels;
  onBuy: (upgradeId: UpgradeId) => Promise<{ ok: boolean; error?: string; toast?: string }>;
  onClose: () => void;
}

const CATEGORIES: { id: UpgradeCategory; label: string; icon: React.ReactNode }[] = [
  { id: 'kitchen', label: 'Kitchen', icon: <Flame className="h-4 w-4" /> },
  { id: 'service', label: 'Service', icon: <Heart className="h-4 w-4" /> },
  { id: 'decoration', label: 'Decor', icon: <Sparkles className="h-4 w-4" /> },
];

export const UpgradeShop: React.FC<UpgradeShopProps> = ({
  coins,
  upgrades,
  onBuy,
  onClose,
}) => {
  const [category, setCategory] = useState<UpgradeCategory>('kitchen');
  const [busyId, setBusyId] = useState<UpgradeId | null>(null);
  const [feedback, setFeedback] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  const items = UPGRADE_DEFS.filter((u) => u.category === category);

  const handlePurchase = async (id: UpgradeId) => {
    setFeedback(null);
    setBusyId(id);
    const res = await onBuy(id);
    setBusyId(null);
    if (res.ok) {
      setFeedback({ text: res.toast ?? 'Upgrade unlocked!', tone: 'ok' });
    } else {
      setFeedback({ text: res.error ?? 'Could not purchase upgrade.', tone: 'err' });
    }
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#3f2b22]/45 p-3">
      <div
        className="game-panel flex max-h-[92vh] w-full max-w-[540px] flex-col gap-3 overflow-y-auto rounded-3xl p-4 sm:p-5"
        role="dialog"
        aria-modal="true"
        aria-label="Restaurant Upgrade Shop"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Store className="h-6 w-6 text-[#f26c4f]" />
            <h2 className="font-display text-xl font-bold text-[#3f2b22] sm:text-2xl">
              Diner Upgrades
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#f5e7d2] px-3 text-sm font-extrabold tabular-nums text-[#3f2b22]">
              <Coins className="h-4 w-4 text-[#d99a26]" />
              {coins}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close upgrade shop"
              className="game-btn-secondary flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl"
            >
              <X className="h-5 w-5 text-[#4f362a]" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="grid grid-cols-3 gap-2">
          {CATEGORIES.map((cat) => {
            const active = category === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setFeedback(null);
                  setCategory(cat.id);
                }}
                className={`${
                  active ? 'game-btn-primary' : 'game-btn-secondary'
                } flex h-11 cursor-pointer items-center justify-center gap-1.5 rounded-2xl text-xs font-extrabold sm:text-sm`}
              >
                {cat.icon}
                <span>{cat.label}</span>
              </button>
            );
          })}
        </div>

        {feedback && (
          <div
            className={`rounded-xl px-3 py-1.5 text-center text-xs font-extrabold ${
              feedback.tone === 'ok'
                ? 'bg-[#dcf3e8] text-[#226d51]'
                : 'bg-[#fbe2d9] text-[#9b3f2e]'
            }`}
            role="status"
          >
            {feedback.text}
          </div>
        )}

        {/* Upgrade Cards */}
        <div className="flex flex-col gap-2.5">
          {items.map((def) => {
            const lv = upgrades[def.id] ?? 0;
            const maxLv = def.costs.length;
            const cost = getUpgradeCost(def.id, lv);
            const isMax = cost === null;
            const canAfford = !isMax && coins >= cost;
            const nextLabel = !isMax ? def.levelLabels[lv] : 'Maxed out';

            return (
              <div
                key={def.id}
                className="flex flex-col justify-between gap-2.5 rounded-2xl border-2 border-[#e5d2b8] bg-[#fffdf8] p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-base font-bold text-[#3f2b22]">
                      {def.name}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      {Array.from({ length: maxLv }).map((_, i) => (
                        <span
                          key={i}
                          className="inline-block h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor: i < lv ? '#49ba96' : '#e5d4bd',
                          }}
                        />
                      ))}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-[#7c5c46]">{def.description}</p>
                  <p className="mt-0.5 text-[11px] font-extrabold text-[#2e8767]">
                    {isMax ? `Complete (${def.levelLabels[maxLv - 1]})` : `Next: ${nextLabel}`}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={isMax || !canAfford || busyId === def.id}
                  onClick={() => void handlePurchase(def.id)}
                  className={`${
                    isMax
                      ? 'game-btn-disabled cursor-default'
                      : canAfford
                        ? 'game-btn-mint cursor-pointer'
                        : 'game-btn-disabled cursor-not-allowed'
                  } flex h-12 min-w-[116px] shrink-0 items-center justify-center gap-1.5 rounded-2xl px-4 font-display text-sm font-bold`}
                >
                  {isMax ? (
                    <>
                      <Check className="h-4 w-4 stroke-[3]" />
                      Maxed
                    </>
                  ) : busyId === def.id ? (
                    'Buying...'
                  ) : (
                    <>
                      <Coins className="h-4 w-4 text-[#ffe082]" />
                      {cost}
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>

        <p className="text-center text-[11px] font-bold text-[#8a684f]">
          Upgrades spend your shared restaurant wallet and persist between shifts.
        </p>
      </div>
    </div>
  );
};
