import React, { useEffect, useRef } from 'react';
import { AdDisplayMode, MonetizeConfig } from '../types/attendance';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export function normalizeAdSenseClientId(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const normalized = s.startsWith('ca-pub-')
    ? s
    : s.startsWith('pub-')
      ? `ca-${s}`
      : s;
  return /^ca-pub-\d{10,24}$/.test(normalized) ? normalized : '';
}

export function normalizeAdSenseSlotId(raw?: string): string {
  const s = String(raw || '').trim().replace(/\D/g, '');
  return /^\d{1,24}$/.test(s) ? s : '';
}

export function resolveEffectiveAdConfig(monetize?: MonetizeConfig): {
  adMode: AdDisplayMode;
  clientId: string;
  slotId: string;
} {
  const envClient = normalizeAdSenseClientId(
    import.meta.env.VITE_ADSENSE_CLIENT_ID as string | undefined
  );
  const envSlot = normalizeAdSenseSlotId(
    import.meta.env.VITE_ADSENSE_SLOT_ID as string | undefined
  );
  const clientId =
    normalizeAdSenseClientId(monetize?.adsenseClientId) || envClient;
  const slotId = normalizeAdSenseSlotId(monetize?.adsenseSlotId) || envSlot;

  let adMode: AdDisplayMode = monetize?.adMode || 'sponsor';
  if (!monetize?.adMode && envClient) {
    adMode = 'adsense';
  }

  return { adMode, clientId, slotId };
}

interface AdBannerProps {
  clientId: string;
  slotId: string;
}

export const AdBanner: React.FC<AdBannerProps> = ({ clientId, slotId }) => {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!clientId || !slotId || pushedRef.current) return;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushedRef.current = true;
    } catch {
      // Ignore if AdSense script is blocked by an ad blocker
    }
  }, [clientId, slotId]);

  if (!clientId || !slotId) {
    return null;
  }

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#131826]/95 p-3 overflow-hidden">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
        Advertisement
      </div>
      <ins
        className="adsbygoogle block w-full min-h-[64px]"
        style={{ display: 'block' }}
        data-ad-client={clientId}
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
};
