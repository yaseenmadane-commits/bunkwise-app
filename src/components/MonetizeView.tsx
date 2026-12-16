import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Coins,
  ExternalLink,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { AdDisplayMode, MonetizeConfig } from '../types/attendance';
import { DEFAULT_MONETIZE_CONFIG } from '../data/sampleSemester';
import { normalizeAdSenseClientId, normalizeAdSenseSlotId } from './AdBanner';

interface MonetizeViewProps {
  monetize: MonetizeConfig;
  onSaveMonetize: (next: MonetizeConfig) => void;
}

export const MonetizeView: React.FC<MonetizeViewProps> = ({
  monetize,
  onSaveMonetize,
}) => {
  const [draft, setDraft] = useState<MonetizeConfig>({
    ...DEFAULT_MONETIZE_CONFIG,
    ...monetize,
  });
  const [saved, setSaved] = useState(false);

  const adMode: AdDisplayMode = draft.adMode || 'sponsor';
  const normalizedClientId = normalizeAdSenseClientId(draft.adsenseClientId);
  const normalizedSlotId = normalizeAdSenseSlotId(draft.adsenseSlotId);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: MonetizeConfig = {
      ...draft,
      adMode,
      adsenseClientId: normalizedClientId,
      adsenseSlotId: normalizedSlotId,
    };
    setDraft(cleaned);
    onSaveMonetize(cleaned);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const modeOptions: Array<{
    id: AdDisplayMode;
    label: string;
    desc: string;
  }> = [
    {
      id: 'sponsor',
      label: 'Sponsor / Affiliate',
      desc: 'Show your custom link banner',
    },
    {
      id: 'adsense',
      label: 'Google AdSense',
      desc: 'Automated Google ads',
    },
    {
      id: 'both',
      label: 'Both',
      desc: 'Sponsor strip + AdSense unit',
    },
    {
      id: 'off',
      label: 'Off',
      desc: 'Hide all ads & banners',
    },
  ];

  return (
    <div className="space-y-5 max-w-3xl">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-6 space-y-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
            <Coins className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Monetize &amp; Ads Setup
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Owner-only dashboard: switch between affiliate/sponsor links and Google AdSense anytime.
            </p>
          </div>
        </div>
      </section>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-6 space-y-5"
      >
        {/* Ad Display Mode */}
        <div className="space-y-2 pb-4 border-b border-slate-200 dark:border-slate-800">
          <span className="text-sm font-semibold text-slate-900 dark:text-white block">
            Monetization Mode
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {modeOptions.map((opt) => {
              const active = adMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      adMode: opt.id,
                      showSponsoredBanner:
                        opt.id === 'sponsor' || opt.id === 'both'
                          ? true
                          : prev.showSponsoredBanner,
                    }))
                  }
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    active
                      ? 'border-indigo-500 bg-indigo-500/10 text-slate-900 dark:text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0F1A] text-slate-600 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Google AdSense Credentials */}
        <div className="space-y-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-500" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Google AdSense Credentials
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Once approved at adsense.google.com, paste your Publisher ID below. Leave Ad Slot ID blank if using AdSense Auto Ads.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Publisher Client ID (ca-pub-...)
              </span>
              <input
                type="text"
                value={draft.adsenseClientId || ''}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    adsenseClientId: e.target.value,
                  }))
                }
                placeholder="ca-pub-1234567890123456"
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-sm font-mono text-slate-900 dark:text-white"
              />
              {Boolean(draft.adsenseClientId?.trim()) && !normalizedClientId && (
                <span className="mt-1 block text-[11px] text-amber-500">
                  Use format ca-pub-1234567890123456 (10–24 digits).
                </span>
              )}
            </label>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Display Ad Unit Slot ID (Optional)
              </span>
              <input
                type="text"
                value={draft.adsenseSlotId || ''}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, adsenseSlotId: e.target.value }))
                }
                placeholder="1234567890"
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-sm font-mono text-slate-900 dark:text-white"
              />
            </label>
          </div>
        </div>

        {/* Sponsor / Affiliate Controls */}
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Sponsor / Affiliate Banner Strip
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Shown on dashboard when mode is Sponsor or Both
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
        </div>

        {/* Live Preview */}
        <div className="space-y-1.5 pt-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Live Sponsor Preview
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

      {/* AdSense Approval Checklist */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-6 space-y-3">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white">
          Google AdSense Readiness Checklist
        </h2>
        <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              <strong>Privacy Policy, Terms, About &amp; Contact:</strong> Live in the site footer and at{' '}
              <code>/privacy</code>, <code>/terms</code>, and <code>/contact</code>.
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>
              <strong>Dynamic AdSense script &amp; <code>/ads.txt</code>:</strong> Automatically loads when you save your <code>ca-pub-...</code> ID above (or set <code>VITE_ADSENSE_CLIENT_ID</code> / <code>ADSENSE_PUBLISHER_ID</code> in Vercel).
            </span>
          </li>
          <li className="flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <span>
              <strong>Before applying at adsense.google.com:</strong> Connect your own custom domain (e.g. <code>bunkwise.in</code>) in Vercel — AdSense usually rejects free <code>.vercel.app</code> subdomains.
            </span>
          </li>
        </ul>
      </section>
    </div>
  );
};
