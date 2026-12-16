import React, { useMemo, useState } from 'react';
import {
  CalendarX2,
  Minus,
  Plus,
  RotateCcw,
  Wand2,
} from 'lucide-react';
import { AppState, CourseStats } from '../types/attendance';
import {
  addDaysToStr,
  calculateSimulatedProjection,
  DAY_FULL_NAMES,
  getEffectiveClassesForDate,
  parseLocalDate,
} from '../utils/attendanceEngine';
import { PercentageRing } from './PercentageRing';

interface WhatIfViewProps {
  state: AppState;
  courseStats: CourseStats[];
  todayStr: string;
  onOpenScanner: () => void;
}

export const WhatIfView: React.FC<WhatIfViewProps> = ({
  state,
  courseStats,
  todayStr,
  onOpenScanner,
}) => {
  const [simMap, setSimMap] = useState<
    Record<string, { attend: number; skip: number }>
  >({});

  const adjustSim = (courseId: string, kind: 'attend' | 'skip', delta: number) => {
    setSimMap((prev) => {
      const curr = prev[courseId] || { attend: 0, skip: 0 };
      const nextVal = Math.max(0, curr[kind] + delta);
      return {
        ...prev,
        [courseId]: { ...curr, [kind]: nextVal },
      };
    });
  };

  // Find next working day with classes so "Skip Next Full Day" simulates realistic multi-course bunk
  const nextWorkingDayInfo = useMemo(() => {
    for (let offset = 1; offset <= 14; offset++) {
      const candidate = addDaysToStr(todayStr, offset);
      const { holiday, classes } = getEffectiveClassesForDate(candidate, state);
      const active = classes.filter(
        (c) => c.status !== 'cancelled' && c.status !== 'rescheduled_out'
      );
      if (!holiday && active.length > 0) {
        return {
          dateStr: candidate,
          dayName: DAY_FULL_NAMES[parseLocalDate(candidate).getDay()],
          classes: active,
        };
      }
    }
    return null;
  }, [todayStr, state]);

  const handleSimulateFullDayBunk = () => {
    if (!nextWorkingDayInfo) return;
    setSimMap((prev) => {
      const next = { ...prev };
      for (const cls of nextWorkingDayInfo.classes) {
        const curr = next[cls.courseId] || { attend: 0, skip: 0 };
        next[cls.courseId] = { ...curr, skip: curr.skip + 1 };
      }
      return next;
    });
  };

  const totalSimStats = useMemo(() => {
    let safeCount = 0;
    let belowCount = 0;
    let lowestSubject: { code: string; percent: number } | null = null;

    for (const s of courseStats) {
      const sim = simMap[s.course.id] || { attend: 0, skip: 0 };
      const proj = calculateSimulatedProjection(
        s.heldSoFar,
        s.attendedSoFar,
        s.totalSemesterClasses,
        s.remainingClasses,
        state.config.targetPercentage,
        sim.attend,
        sim.skip
      );
      const simHeld = s.heldSoFar + sim.attend + sim.skip;
      if (simHeld === 0 || proj.percent >= state.config.targetPercentage) {
        safeCount++;
      } else {
        belowCount++;
      }
      if (!lowestSubject || proj.percent < lowestSubject.percent) {
        lowestSubject = { code: s.course.code, percent: proj.percent };
      }
    }

    return {
      safeCount,
      belowCount,
      totalCourses: courseStats.length,
      lowestSubject,
    };
  }, [courseStats, simMap, state.config.targetPercentage]);

  const hasAnySim = Object.values(simMap).some(
    (v) => v.attend > 0 || v.skip > 0
  );

  if (courseStats.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-10 text-center space-y-4">
        <Wand2 className="w-8 h-8 mx-auto text-fuchsia-500" />
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
          What-If Bunk Simulator
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          Scan your timetable or add subjects first to test future skips independently per subject without touching real logs.
        </p>
        <button
          type="button"
          onClick={onOpenScanner}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 text-white text-sm font-semibold"
        >
          Scan Timetable Photo
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-5 md:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              What-If Bunk Simulator
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
              Every subject must independently stay ≥ {state.config.targetPercentage}% — test skips per subject without touching real records.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {nextWorkingDayInfo && (
              <button
                type="button"
                onClick={handleSimulateFullDayBunk}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-500/35 bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/25 min-h-[38px]"
              >
                <CalendarX2 className="w-3.5 h-3.5" />
                <span>
                  Simulate Skipping {nextWorkingDayInfo.dayName} ({nextWorkingDayInfo.classes.length} classes)
                </span>
              </button>
            )}

            {hasAnySim && (
              <button
                type="button"
                onClick={() => setSimMap({})}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[38px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset All</span>
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#171E30] p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              SUBJECTS ≥ {state.config.targetPercentage}%
            </p>
            <p
              className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                totalSimStats.belowCount === 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-500 dark:text-rose-400'
              }`}
            >
              {totalSimStats.safeCount}/{totalSimStats.totalCourses}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#171E30] p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              SUBJECTS BELOW {state.config.targetPercentage}%
            </p>
            <p
              className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                totalSimStats.belowCount === 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-500 dark:text-rose-400'
              }`}
            >
              {totalSimStats.belowCount}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#171E30] p-4">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              LOWEST PROJECTED SUBJECT
            </p>
            <p
              className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                totalSimStats.lowestSubject &&
                totalSimStats.lowestSubject.percent < state.config.targetPercentage
                  ? 'text-rose-500 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {totalSimStats.lowestSubject
                ? `${totalSimStats.lowestSubject.code} · ${totalSimStats.lowestSubject.percent.toFixed(1)}%`
                : '—'}
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {courseStats.map((s) => {
          const sim = simMap[s.course.id] || { attend: 0, skip: 0 };
          const proj = calculateSimulatedProjection(
            s.heldSoFar,
            s.attendedSoFar,
            s.totalSemesterClasses,
            s.remainingClasses,
            state.config.targetPercentage,
            sim.attend,
            sim.skip
          );
          const isShort = proj.percent < state.config.targetPercentage;
          const isActive = sim.attend > 0 || sim.skip > 0;

          return (
            <article
              key={s.course.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {s.course.code} · {s.course.type}
                  </p>
                  <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {s.course.name}
                  </h3>
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1">
                    {isActive
                      ? `Now ${s.currentPercent.toFixed(1)}% → Projected ${proj.percent.toFixed(1)}%`
                      : `Current: ${s.attendedSoFar}/${s.heldSoFar} (${s.currentPercent.toFixed(1)}%)`}
                  </p>
                </div>

                <PercentageRing
                  percentage={proj.percent}
                  target={state.config.targetPercentage}
                  size={64}
                  strokeWidth={6}
                  decimals={0}
                  showLabel={false}
                />
              </div>

              <div
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  isShort
                    ? 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-200'
                    : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-200'
                }`}
              >
                {isShort
                  ? proj.isRecoverableInSem
                    ? `Need next ${proj.classesNeededToRecover} straight to return to ${state.config.targetPercentage}%`
                    : `Max possible becomes ${proj.maxPossiblePercent.toFixed(1)}% (Unrecoverable)`
                  : `Safe! Can still bunk ${proj.bunkBudgetNow} right now (${proj.totalSemBunksLeft} sem skips left)`}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] p-0.5">
                    <button
                      type="button"
                      onClick={() => adjustSim(s.course.id, 'skip', -1)}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                      aria-label={`Decrease bunks for ${s.course.code}`}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2 text-xs font-mono font-semibold text-rose-600 dark:text-rose-400">
                      Bunk +{sim.skip}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustSim(s.course.id, 'skip', 1)}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                      aria-label={`Increase bunks for ${s.course.code}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] p-0.5">
                    <button
                      type="button"
                      onClick={() => adjustSim(s.course.id, 'attend', -1)}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                      aria-label={`Decrease attends for ${s.course.code}`}
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-2 text-xs font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                      Attend +{sim.attend}
                    </span>
                    <button
                      type="button"
                      onClick={() => adjustSim(s.course.id, 'attend', 1)}
                      className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                      aria-label={`Increase attends for ${s.course.code}`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isActive && (
                  <button
                    type="button"
                    onClick={() =>
                      setSimMap((prev) => ({
                        ...prev,
                        [s.course.id]: { attend: 0, skip: 0 },
                      }))
                    }
                    className="text-xs font-semibold text-indigo-500 hover:underline"
                  >
                    Reset
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
