import React from 'react';

interface PercentageRingProps {
  percentage: number;
  target: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  decimals?: number;
  showLabel?: boolean;
}

export const PercentageRing: React.FC<PercentageRingProps> = ({
  percentage,
  target,
  size = 68,
  strokeWidth = 6,
  label = 'Overall',
  decimals = 0,
  showLabel = false,
}) => {
  const clamped = Math.max(0, Math.min(100, percentage));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const isShortage = clamped < target;
  const isBorderline = !isShortage && clamped < target + 4;

  const strokeColor = isShortage
    ? 'stroke-rose-400'
    : isBorderline
      ? 'stroke-amber-400'
      : 'stroke-emerald-400';

  const textColor = isShortage
    ? 'text-rose-600 dark:text-slate-100'
    : isBorderline
      ? 'text-amber-600 dark:text-slate-100'
      : 'text-emerald-600 dark:text-slate-100';

  const formatted =
    decimals === 0 ? `${Math.round(clamped)}%` : `${clamped.toFixed(decimals)}%`;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-slate-200 dark:stroke-slate-800"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={`${strokeColor} transition-all duration-300 ease-out`}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span
          className={`font-mono ${
            size >= 100 ? 'text-2xl' : 'text-[13px]'
          } font-bold tracking-tight tabular-nums ${textColor}`}
        >
          {formatted}
        </span>
        {showLabel && (
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {label}
          </span>
        )}
      </div>
    </div>
  );
};
