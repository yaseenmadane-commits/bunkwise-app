import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { AppState } from '../types/attendance';
import {
  calculateAttendanceTrends,
  TrendPoint,
} from '../utils/attendanceEngine';

interface AttendanceTrendsSectionProps {
  state: AppState;
  todayStr: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: TrendPoint }>;
  target: number;
}

const TrendTooltip: React.FC<CustomTooltipProps> = ({
  active,
  payload,
  target,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0].payload;
  const isBelow = pt.cumulativePercent < target;
  const isDrop = pt.deltaFromPrev < 0;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#191D26] p-3 shadow-xl text-xs space-y-1.5 min-w-[190px]">
      <div className="flex items-center justify-between gap-3">
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {pt.label}
        </span>
        <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
          {pt.fullDate}
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
        <span className="text-slate-500 dark:text-slate-400">Cumulative</span>
        <span
          className={`font-mono text-sm font-bold tabular-nums ${
            isBelow
              ? 'text-rose-600 dark:text-rose-400'
              : 'text-emerald-600 dark:text-emerald-400'
          }`}
        >
          {pt.cumulativePercent.toFixed(1)}%
        </span>
      </div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-slate-500 dark:text-slate-400">
          Period Rate
        </span>
        <span className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
          {pt.periodPercent.toFixed(1)}% ({pt.attended}/{pt.held})
        </span>
      </div>
      {pt.deltaFromPrev !== 0 && (
        <div className="flex items-baseline justify-between gap-3">
          <span className="text-slate-500 dark:text-slate-400">Change</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              isDrop
                ? 'text-rose-600 dark:text-rose-400'
                : 'text-emerald-600 dark:text-emerald-400'
            }`}
          >
            {pt.deltaFromPrev > 0 ? '+' : ''}
            {pt.deltaFromPrev.toFixed(1)}%
          </span>
        </div>
      )}
      {pt.absent > 0 && (
        <div className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
          {pt.absent} class{pt.absent === 1 ? '' : 'es'} marked absent
        </div>
      )}
    </div>
  );
};

export const AttendanceTrendsSection: React.FC<AttendanceTrendsSectionProps> = ({
  state,
  todayStr,
}) => {
  const [courseFilter, setCourseFilter] = useState<string>(
    state.courses[0]?.id || ''
  );
  const [granularity, setGranularity] = useState<'daily' | 'weekly'>('daily');

  const resolvedCourseId =
    state.courses.some((c) => c.id === courseFilter)
      ? courseFilter
      : state.courses[0]?.id || '';

  const target = state.config.targetPercentage;

  const data = useMemo(
    () =>
      calculateAttendanceTrends(state, todayStr, resolvedCourseId, granularity),
    [state, todayStr, resolvedCourseId, granularity]
  );

  const insights = useMemo(() => {
    if (data.length === 0) return null;
    let sharpestDrop: TrendPoint | null = null;
    let lowestPoint = data[0];
    let belowTargetPeriods = 0;

    for (const pt of data) {
      if (pt.cumulativePercent < target) belowTargetPeriods++;
      if (pt.cumulativePercent < lowestPoint.cumulativePercent) {
        lowestPoint = pt;
      }
      if (
        pt.deltaFromPrev < 0 &&
        (!sharpestDrop || pt.deltaFromPrev < sharpestDrop.deltaFromPrev)
      ) {
        sharpestDrop = pt;
      }
    }

    const latest = data[data.length - 1];
    return {
      sharpestDrop,
      lowestPoint,
      belowTargetPeriods,
      latest,
    };
  }, [data, target]);

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] p-5 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Course Attendance Trends
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Individual course trajectory against its {target}% mandatory threshold to spot dips early.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={resolvedCourseId}
            onChange={(e) => setCourseFilter(e.target.value)}
            aria-label="Select course for trend chart"
            disabled={state.courses.length === 0}
            className="min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-xs font-medium text-slate-800 dark:text-slate-200"
          >
            {state.courses.length === 0 ? (
              <option value="">No courses added</option>
            ) : (
              state.courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))
            )}
          </select>

          <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-[#0B0D11] border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setGranularity('daily')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[34px] transition-colors ${
                granularity === 'daily'
                  ? 'bg-white dark:bg-[#1C212C] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Daily
            </button>
            <button
              type="button"
              onClick={() => setGranularity('weekly')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[34px] transition-colors ${
                granularity === 'weekly'
                  ? 'bg-white dark:bg-[#1C212C] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Weekly
            </button>
          </div>
        </div>
      </div>

      {data.length === 0 ? (
        <div className="h-56 flex items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
          No held classes recorded in this period yet to plot trends.
        </div>
      ) : (
        <>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={data}
                margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="bunkTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366F1" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#6366F1" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgba(148, 163, 184, 0.16)"
                />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={20}
                />
                <YAxis
                  domain={[
                    (dataMin: number) => Math.max(0, Math.floor((Math.min(dataMin, target) - 10) / 5) * 5),
                    100,
                  ]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#94A3B8' }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip content={<TrendTooltip target={target} />} />
                <ReferenceLine
                  y={target}
                  stroke="#EF4444"
                  strokeDasharray="5 4"
                  strokeWidth={1.5}
                  label={{
                    value: `${target}% Mandatory`,
                    position: 'insideTopRight',
                    fill: '#EF4444',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativePercent"
                  stroke="#6366F1"
                  strokeWidth={2.5}
                  fill="url(#bunkTrendFill)"
                  activeDot={{ r: 5, strokeWidth: 2, stroke: '#FFFFFF' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          {insights && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="flex items-center gap-2.5">
                {insights.latest.cumulativePercent >= target ? (
                  <TrendingUp className="w-4 h-4 text-emerald-500 shrink-0" />
                ) : (
                  <TrendingDown className="w-4 h-4 text-rose-500 shrink-0" />
                )}
                <div>
                  <span className="text-slate-500 dark:text-slate-400">
                    Current Standing:{' '}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100">
                    {insights.latest.cumulativePercent.toFixed(1)}%
                  </span>
                </div>
              </div>

              <div>
                <span className="text-slate-500 dark:text-slate-400">
                  Sharpest Drop:{' '}
                </span>
                {insights.sharpestDrop ? (
                  <span className="font-mono font-semibold tabular-nums text-rose-600 dark:text-rose-400">
                    {insights.sharpestDrop.deltaFromPrev.toFixed(1)}% on{' '}
                    {insights.sharpestDrop.label}
                  </span>
                ) : (
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    None (100% steady)
                  </span>
                )}
              </div>

              <div>
                <span className="text-slate-500 dark:text-slate-400">
                  Lowest Point:{' '}
                </span>
                <span className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                  {insights.lowestPoint.cumulativePercent.toFixed(1)}% (
                  {insights.lowestPoint.label})
                </span>
                {insights.belowTargetPeriods > 0 && (
                  <span className="text-rose-600 dark:text-rose-400 ml-1">
                    · {insights.belowTargetPeriods} under {target}%
                  </span>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
};
