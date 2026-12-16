import React, { useState } from 'react';
import { Check, Coins, ExternalLink, RotateCcw } from 'lucide-react';
import { MonetizeConfig } from '../types/attendance';
import { DEFAULT_MONETIZE_CONFIG } from '../data/sampleSemester';

interface MonetizeViewProps {
  monetize: MonetizeConfig;
  onSaveMonetize: (next: MonetizeConfig) => void;
}

export const MonetizeView: React.FC<MonetizeViewProps> = ({
  monetize,
  onSaveMonetize,
}) => {
  const [draft, setDraft] = useState<MonetizeConfig>(monetize);
  const [saved, setSaved] = useState(false);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveMonetize(draft);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-6 space-y-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Monetize &amp; Sponsored Placement
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Configure the top dashboard sponsor strip, partner referral link, or hide promos cleanly.
            </p>
          </div>
        </div>
      </section>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-slate-200 dark:border-slate-800">
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Show Sponsored Promo Banner on Dashboard
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Controls the top placement above the Attendance Command Center
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setDraft((prev) => ({
                ...prev,
                showSponsoredBanner: !prev.showSponsoredBanner,
              }))
            }
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
              draft.showSponsoredBanner
                ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-600 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
            }`}
          >
            {draft.showSponsoredBanner ? 'Visible' : 'Hidden'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block sm:col-span-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Badge Label
            </span>
            <input
              type="text"
              value={draft.sponsorTag}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, sponsorTag: e.target.value }))
              }
              placeholder="SPONSORED"
              className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-xs font-bold uppercase text-slate-900 dark:text-white"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Banner Headline
            </span>
            <input
              type="text"
              value={draft.sponsorTitle}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, sponsorTitle: e.target.value }))
              }
              className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-sm text-slate-900 dark:text-white"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block sm:col-span-1">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              CTA Button Text
            </span>
            <input
              type="text"
              value={draft.sponsorCta}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, sponsorCta: e.target.value }))
              }
              placeholder="Try Free"
              className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-sm text-slate-900 dark:text-white"
            />
          </label>
          <label className="block sm:col-span-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Destination URL
            </span>
            <input
              type="url"
              value={draft.sponsorUrl}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, sponsorUrl: e.target.value }))
              }
              placeholder="https://..."
              className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-sm text-slate-900 dark:text-white"
            />
          </label>
        </div>

        {/* Live Preview */}
        <div className="space-y-1.5 pt-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Live Banner Preview
          </span>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1A] px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold tracking-wider text-amber-600 dark:text-amber-300 uppercase shrink-0">
                {draft.sponsorTag || 'SPONSORED'}
              </span>
              <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 truncate">
                {draft.sponsorTitle || 'Sponsored placement text'}
              </span>
            </div>
            <span className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-gradient-to-r from-pink-500/20 to-rose-400/25 border border-pink-400/35 text-pink-700 dark:text-pink-200 text-xs font-semibold shrink-0">
              <span>{draft.sponsorCta || 'Try Free'}</span>
              <ExternalLink className="w-3 h-3" />
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={() => setDraft({ ...DEFAULT_MONETIZE_CONFIG })}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 min-h-[40px]"
          >
            {saved ? (
              <>
                <Check className="w-4 h-4" />
                <span>Saved Placement</span>
              </>
            ) : (
              <span>Save Placement</span>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
