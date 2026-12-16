import React, { useMemo } from 'react';
import {
  ArrowLeftRight,
  Ban,
  Calendar,
  CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  Flame,
  Lightbulb,
  Pencil,
  Plus,
  Siren,
  Sparkles,
  Star,
  Umbrella,
  Wand2,
  X,
} from 'lucide-react';
import {
  AppState,
  AttendanceStatus,
  Course,
  CourseStats,
  EffectiveClassInstance,
  SemesterSummary,
} from '../types/attendance';
import { AdBanner, resolveEffectiveAdConfig } from './AdBanner';
import {
  addDaysToStr,
  DAY_FULL_NAMES,
  getEffectiveClassesForDate,
  parseLocalDate,
} from '../utils/attendanceEngine';
import { DEFAULT_MONETIZE_CONFIG } from '../data/sampleSemester';
import { PercentageRing } from './PercentageRing';
import { generateAttendanceReportPDF } from '../utils/pdfReport';

export type BunkNavTab =
  | 'dashboard'
  | 'scan'
  | 'calendar'
  | 'whatif'
  | 'timetable'
  | 'monetize';

interface TodayViewProps {
  state: AppState;
  todayStr: string;
  selectedDate: string;
  onSelectDate: (dateStr: string) => void;
  courseStats: CourseStats[];
  semesterSummary: SemesterSummary;
  onSetClassStatus: (
    instance: EffectiveClassInstance,
    status: 'present' | 'absent' | 'od' | 'cancelled'
  ) => void;
  onCancelAllDay: (
    dateStr: string,
    classes: EffectiveClassInstance[],
    restore: boolean
  ) => void;
  onOpenReschedule: (instance: EffectiveClassInstance) => void;
  onOpenAddExtra: () => void;
  onOpenSettings: () => void;
  onOpenScanner: () => void;
  onOpenBaseline: (courseStats: CourseStats) => void;
  onRemoveHoliday: (holidayId: string) => void;
  onLoadDemo: () => void;
  onNavigateTab: (tab: BunkNavTab) => void;
  onAddFirstCourse?: (course: Omit<Course, 'id'>) => void;
  isOwner?: boolean;
}

export const TodayView: React.FC<TodayViewProps> = ({
  state,
  todayStr,
  selectedDate,
  onSelectDate,
  courseStats,
  semesterSummary,
  onSetClassStatus,
  onCancelAllDay,
  onOpenReschedule,
  onOpenAddExtra,
  onOpenSettings,
  onOpenScanner,
  onOpenBaseline,
  onRemoveHoliday,
  onLoadDemo,
  onNavigateTab,
  isOwner = false,
}) => {
  const { holiday, specialWorkingDay, classes } = useMemo(
    () => getEffectiveClassesForDate(selectedDate, state),
    [selectedDate, state]
  );

  const monetize = state.monetize || DEFAULT_MONETIZE_CONFIG;
  const effectiveAds = resolveEffectiveAdConfig(monetize);
  const showSponsorStrip =
    (effectiveAds.adMode === 'sponsor' || effectiveAds.adMode === 'both') &&
    monetize.showSponsoredBanner &&
    Boolean(monetize.sponsorUrl || isOwner);
  const showAdSenseSlot =
    (effectiveAds.adMode === 'adsense' || effectiveAds.adMode === 'both') &&
    Boolean(effectiveAds.clientId && effectiveAds.slotId);
  const selectedDateObj = parseLocalDate(selectedDate);
  const dayFullName = DAY_FULL_NAMES[selectedDateObj.getDay()];

  const [courseFilter, setCourseFilter] = React.useState<'all' | 'risk' | 'safe'>('all');

  const statsMap = useMemo(
    () => new Map(courseStats.map((s) => [s.course.id, s])),
    [courseStats]
  );

  const lowestCourse = useMemo(() => {
    if (courseStats.length === 0) return null;
    return [...courseStats].sort((a, b) => a.currentPercent - b.currentPercent)[0];
  }, [courseStats]);

  const filteredCourseStats = useMemo(() => {
    if (courseFilter === 'risk') {
      return courseStats.filter((s) => s.currentPercent < state.config.targetPercentage);
    }
    if (courseFilter === 'safe') {
      return courseStats.filter((s) => s.currentPercent >= state.config.targetPercentage);
    }
    return courseStats;
  }, [courseStats, courseFilter, state.config.targetPercentage]);

  const activeClasses = classes.filter(
    (c) => c.status !== 'cancelled' && c.status !== 'rescheduled_out'
  );
  const allCancelled =
    classes.length > 0 &&
    classes.every(
      (c) => c.status === 'cancelled' || c.status === 'rescheduled_out'
    );

  const absentTodayCount = classes.filter((c) => c.status === 'absent').length;
  const odTodayCount = classes.filter((c) => c.status === 'od').length;
  const cancelledTodayCount = classes.filter(
    (c) => c.status === 'cancelled' || c.status === 'rescheduled_out'
  ).length;

  const todaySummaryLabel =
    classes.length === 0
      ? holiday
        ? `Holiday · ${holiday.title}`
        : 'No scheduled classes'
      : absentTodayCount === 0 && odTodayCount === 0 && cancelledTodayCount === 0
        ? 'All auto-marked Present'
        : `${activeClasses.length - absentTodayCount} present · ${absentTodayCount} bunked${
            cancelledTodayCount > 0 ? ` · ${cancelledTodayCount} off` : ''
          }`;

  const getStatusBadge = (status: AttendanceStatus) => {
    switch (status) {
      case 'present':
        return {
          label: 'PRESENT',
          cls: 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300',
        };
      case 'absent':
        return {
          label: 'BUNKED',
          cls: 'bg-rose-500/15 border-rose-500/35 text-rose-600 dark:text-rose-300',
        };
      case 'od':
        return {
          label: 'OD',
          cls: 'bg-indigo-500/15 border-indigo-500/35 text-indigo-600 dark:text-indigo-300',
        };
      case 'cancelled':
        return {
          label: 'CANCELLED',
          cls: 'bg-slate-500/15 border-slate-500/30 text-slate-500 dark:text-slate-400',
        };
      case 'rescheduled_out':
        return {
          label: 'SWAPPED',
          cls: 'bg-amber-500/15 border-amber-500/35 text-amber-600 dark:text-amber-300',
        };
    }
  };

  if (state.courses.length === 0) {
    return (
      <div className="space-y-5">
        {showSponsorStrip && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#131826] px-4 py-2.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold tracking-wider text-amber-600 dark:text-amber-300 uppercase shrink-0">
                {monetize.sponsorTag || 'SPONSORED'}
              </span>
              <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 truncate">
                {monetize.sponsorTitle}
              </span>
            </div>
            {monetize.sponsorUrl ? (
              <a
                href={monetize.sponsorUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-gradient-to-r from-pink-500/20 to-rose-400/20 border border-pink-400/30 text-pink-700 dark:text-pink-200 text-xs font-semibold shrink-0 hover:opacity-90"
              >
                <span>{monetize.sponsorCta || 'Try Free'}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onNavigateTab('monetize')}
                className="px-3.5 py-1 rounded-full bg-gradient-to-r from-pink-500/20 to-rose-400/20 border border-pink-400/30 text-pink-700 dark:text-pink-200 text-xs font-semibold shrink-0 hover:opacity-90"
              >
                {monetize.sponsorCta || 'Try Free'}
              </button>
            )}
          </div>
        )}

        {showAdSenseSlot && (
          <AdBanner clientId={effectiveAds.clientId} slotId={effectiveAds.slotId} />
        )}

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-8 md:p-12 text-center max-w-2xl mx-auto">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-rose-500 via-fuchsia-500 to-amber-400 text-white flex items-center justify-center font-bold text-sm shadow-lg shadow-rose-500/20 mb-4">
            85%
          </div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Start Your 85% Attendance Tracker
          </h1>
          <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 max-w-lg mx-auto leading-relaxed">
            Scan your college timetable photo with AI, add courses manually in Timetable &amp; Courses, or reload the CSE Sem 5 Demo to explore.
          </p>
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 via-rose-500 to-amber-500 text-white text-sm font-semibold hover:opacity-95 min-h-[44px]"
            >
              <Camera className="w-4 h-4" />
              <span>Scan Timetable Photo</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('timetable')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#171E30] text-slate-800 dark:text-slate-100 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>Add Courses Manually</span>
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-sm font-semibold hover:bg-amber-500/20 min-h-[44px]"
            >
              <Sparkles className="w-4 h-4" />
              <span>Load Demo</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* 1. Sponsored Promo / AdSense Strip */}
      {showSponsorStrip && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#131826]/95 px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-[10px] font-bold tracking-wider text-amber-600 dark:text-amber-300 uppercase shrink-0">
              {monetize.sponsorTag || 'SPONSORED'}
            </span>
            <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 truncate">
              {monetize.sponsorTitle}
            </span>
          </div>
          {monetize.sponsorUrl ? (
            <a
              href={monetize.sponsorUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-gradient-to-r from-pink-500/20 to-rose-400/25 border border-pink-400/35 text-pink-700 dark:text-pink-200 text-xs font-semibold shrink-0 hover:opacity-90"
            >
              <span>{monetize.sponsorCta || 'Try Free'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => onNavigateTab('monetize')}
              className="px-3.5 py-1 rounded-full bg-gradient-to-r from-pink-500/20 to-rose-400/25 border border-pink-400/35 text-pink-700 dark:text-pink-200 text-xs font-semibold shrink-0 hover:opacity-90"
            >
              {monetize.sponsorCta || 'Try Free'}
            </button>
          )}
        </div>
      )}

      {showAdSenseSlot && (
        <AdBanner clientId={effectiveAds.clientId} slotId={effectiveAds.slotId} />
      )}

      {/* 2. Attendance Command Center */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#131826] p-5 md:p-6 space-y-5">
        <div className="space-y-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Attendance Command Center
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Independent {state.config.targetPercentage}% criteria per course · Auto-marked Present daily unless marked Absent
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#1B2234] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#232C42] transition-colors min-h-[36px]"
            >
              <Calendar className="w-3.5 h-3.5 text-sky-500 dark:text-sky-400" />
              <span>Sem Dates +/-</span>
            </button>

            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#1B2234] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#232C42] transition-colors min-h-[36px]"
            >
              <Camera className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
              <span>Scan Photo</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('whatif')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#1B2234] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#232C42] transition-colors min-h-[36px]"
            >
              <Wand2 className="w-3.5 h-3.5 text-fuchsia-500 dark:text-fuchsia-400" />
              <span>What-If Bunk</span>
            </button>

            <button
              type="button"
              onClick={onOpenAddExtra}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gradient-to-r from-pink-500 via-rose-500 to-rose-400 text-white text-xs font-semibold hover:opacity-95 transition-opacity shadow-sm shadow-pink-500/20 min-h-[36px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Extra Class</span>
            </button>
          </div>
        </div>

        {/* 4 Subject-Independent KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#171E30]/90 p-4 space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              SUBJECTS ≥ {state.config.targetPercentage}%
            </p>
            <p
              className={`font-mono text-2xl font-bold tabular-nums ${
                semesterSummary.coursesBelowTarget === 0
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-500 dark:text-rose-400'
              }`}
            >
              {semesterSummary.coursesMeetingTarget}/{semesterSummary.totalCourses}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {semesterSummary.coursesBelowTarget === 0
                ? `All subjects ≥ ${state.config.targetPercentage}%`
                : `${semesterSummary.coursesBelowTarget} subject(s) below ${state.config.targetPercentage}%`}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#171E30]/90 p-4 space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              LOWEST SUBJECT
            </p>
            <p
              className={`font-mono text-2xl font-bold tabular-nums ${
                lowestCourse && lowestCourse.currentPercent < state.config.targetPercentage
                  ? 'text-rose-500 dark:text-rose-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {lowestCourse ? `${Math.round(lowestCourse.currentPercent)}%` : '—'}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug truncate">
              {lowestCourse
                ? `${lowestCourse.course.code} · ${
                    lowestCourse.statusLabel === 'Shortage'
                      ? `Need next ${lowestCourse.classesNeededToRecover}`
                      : `Can bunk ${lowestCourse.bunkBudgetNow}`
                  }`
                : 'No subjects yet'}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#171E30]/90 p-4 space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              TODAY&apos;S CLASSES
            </p>
            <p className="font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
              {activeClasses.length}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              {todaySummaryLabel}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#171E30]/90 p-4 space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              MANDATORY CRITERIA
            </p>
            <p className="font-mono text-2xl font-bold tabular-nums text-sky-600 dark:text-sky-400">
              {state.config.targetPercentage}% / subj
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
              Independent per subject · No cross-averaging
            </p>
          </div>
        </div>
      </section>

      {/* 3. Today's Classes · Auto-Present */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#131826] p-5 md:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base md:text-lg font-bold text-slate-900 dark:text-white">
                Today&apos;s Classes · Auto-Present
              </h2>
              {selectedDate !== todayStr && (
                <button
                  type="button"
                  onClick={() => onSelectDate(todayStr)}
                  className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 text-[11px] font-semibold hover:bg-indigo-500/25"
                >
                  Back to Today
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {dayFullName} Schedule ({selectedDate}) · Tap{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                ⇄ Swap
              </span>{' '}
              if faculty substituted or{' '}
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                ⊘ Cancel
              </span>{' '}
              if called off
              {specialWorkingDay && !holiday
                ? ` · ${specialWorkingDay.title}`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Compact day navigation */}
            <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#171E30] p-0.5">
              <button
                type="button"
                onClick={() => onSelectDate(addDaysToStr(selectedDate, -1))}
                aria-label="Previous day"
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <label className="relative px-2 text-xs font-mono text-slate-600 dark:text-slate-300 cursor-pointer flex items-center gap-1">
                <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                <span>{selectedDate}</span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => {
                    if (e.target.value) onSelectDate(e.target.value);
                  }}
                  aria-label="Choose schedule date"
                  className="absolute inset-0 opacity-0 cursor-pointer"
                />
              </label>
              <button
                type="button"
                onClick={() => onSelectDate(addDaysToStr(selectedDate, 1))}
                aria-label="Next day"
                className="min-h-[30px] min-w-[30px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {classes.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onCancelAllDay(selectedDate, classes, allCancelled)
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors min-h-[34px] ${
                  allCancelled
                    ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300 hover:bg-emerald-500/25'
                    : 'bg-rose-500/15 border-rose-500/35 text-rose-600 dark:text-rose-300 hover:bg-rose-500/25'
                }`}
              >
                <Ban className="w-3.5 h-3.5" />
                <span>{allCancelled ? 'Restore All Today' : 'Cancel All Today'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onNavigateTab('calendar')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline px-1.5 py-1 whitespace-nowrap"
            >
              View Full Calendar →
            </button>
          </div>
        </div>

        {holiday ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#171E30]/70 p-6 text-center space-y-2.5">
            <div className="w-10 h-10 mx-auto rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
              <Umbrella className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {holiday.title}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Classes on this date are excluded from semester attendance totals.
            </p>
            <button
              type="button"
              onClick={() => onRemoveHoliday(holiday.id)}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Restore Regular Classes
            </button>
          </div>
        ) : classes.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#171E30]/70 p-6 text-center space-y-2.5">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No classes scheduled on {dayFullName} ({selectedDate})
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Take a breather, or add a makeup class if faculty scheduled one.
            </p>
            <button
              type="button"
              onClick={onOpenAddExtra}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Extra Class</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {classes.map((inst) => {
              const badge = getStatusBadge(inst.status);
              const isCancelled =
                inst.status === 'cancelled' || inst.status === 'rescheduled_out';
              const cStats = statsMap.get(inst.courseId);
              const targetInt = Math.round(state.config.targetPercentage);
              let ifBunkedPct = cStats ? cStats.currentPercent : 100;
              let ifBunkedDropsBelow = false;
              if (cStats && !isCancelled && inst.status !== 'absent') {
                const nextAtt =
                  inst.date <= todayStr
                    ? Math.max(0, cStats.attendedSoFar - 1)
                    : cStats.attendedSoFar;
                const nextHeld =
                  inst.date <= todayStr ? cStats.heldSoFar : cStats.heldSoFar + 1;
                ifBunkedPct = nextHeld > 0 ? (nextAtt / nextHeld) * 100 : 100;
                ifBunkedDropsBelow =
                  nextHeld > 0 && 100 * nextAtt < targetInt * nextHeld;
              }

              return (
                <div
                  key={inst.instanceId}
                  className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#171E30]/90 p-4 space-y-3 transition-opacity ${
                    isCancelled ? 'opacity-70' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-[11px] font-bold font-mono uppercase tracking-wider text-amber-600 dark:text-amber-400">
                        {inst.course.code} · {inst.type.toUpperCase()}
                      </p>
                      <h3
                        className={`text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate ${
                          isCancelled ? 'line-through' : ''
                        }`}
                      >
                        {inst.course.name}
                      </h3>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                        {inst.startTime}–{inst.endTime}
                        {inst.room ? ` · ${inst.room}` : ''}
                        {inst.kind === 'extra' && inst.reason
                          ? ` · ${inst.reason}`
                          : ''}
                      </p>
                      {cStats && (
                        <p className="text-[11px] font-mono pt-0.5 flex flex-wrap items-center gap-1.5">
                          <span
                            className={`font-bold ${
                              cStats.statusLabel === 'Shortage'
                                ? 'text-rose-500 dark:text-rose-400'
                                : cStats.statusLabel === 'Borderline'
                                  ? 'text-amber-600 dark:text-amber-300'
                                  : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {cStats.currentPercent.toFixed(1)}% ({cStats.attendedSoFar}/{cStats.heldSoFar})
                          </span>
                          {!isCancelled && inst.status !== 'absent' && (
                            <span
                              className={
                                ifBunkedDropsBelow
                                  ? 'text-rose-500 dark:text-rose-300'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              · If bunked: {ifBunkedPct.toFixed(1)}%
                              {ifBunkedDropsBelow ? ` (<${state.config.targetPercentage}%)` : ''}
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold tracking-wider uppercase ${badge.cls}`}
                      >
                        {badge.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenReschedule(inst)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-300 hover:text-indigo-500 dark:hover:text-indigo-400"
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                        <span>Swap</span>
                      </button>
                    </div>
                  </div>

                  {/* 4 Inline Status Action Buttons */}
                  <div className="grid grid-cols-4 gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => onSetClassStatus(inst, 'present')}
                      className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition-colors min-h-[34px] ${
                        inst.status === 'present'
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-700 dark:text-emerald-300'
                          : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#131826] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Check className="w-3 h-3 shrink-0" />
                      <span>Present</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSetClassStatus(inst, 'absent')}
                      className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition-colors min-h-[34px] ${
                        inst.status === 'absent'
                          ? 'bg-rose-500/20 border-rose-500/50 text-rose-700 dark:text-rose-300'
                          : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#131826] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <X className="w-3 h-3 shrink-0" />
                      <span>Bunk</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSetClassStatus(inst, 'od')}
                      className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition-colors min-h-[34px] ${
                        inst.status === 'od'
                          ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-700 dark:text-indigo-300'
                          : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#131826] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Star className="w-3 h-3 shrink-0" />
                      <span>OD</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSetClassStatus(inst, 'cancelled')}
                      className={`inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg border text-[11px] font-semibold transition-colors min-h-[34px] ${
                        inst.status === 'cancelled'
                          ? 'bg-slate-500/25 border-slate-400/50 text-slate-800 dark:text-slate-200'
                          : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#131826] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Ban className="w-3 h-3 shrink-0" />
                      <span>Cancel</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Per-Course 85% Tracker */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800/90 bg-white dark:bg-[#131826] p-5 md:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base md:text-lg font-bold text-slate-900 dark:text-white">
              Per-Subject {state.config.targetPercentage}% Tracker
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Each subject is independent — stay ≥ {state.config.targetPercentage}% in every single subject
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#171E30]">
              {(
                [
                  ['all', `All (${courseStats.length})`],
                  ['risk', `Below ${state.config.targetPercentage}% (${semesterSummary.coursesBelowTarget})`],
                  ['safe', `Safe (${semesterSummary.coursesMeetingTarget})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setCourseFilter(key)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                    courseFilter === key
                      ? 'bg-white dark:bg-[#232C42] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                generateAttendanceReportPDF(
                  state,
                  courseStats,
                  semesterSummary,
                  todayStr
                )
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-[#1B2234] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#232C42] transition-colors min-h-[36px]"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Print / Save PDF</span>
            </button>
          </div>
        </div>

        {filteredCourseStats.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#171E30]/70 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {courseFilter === 'risk'
              ? `All subjects are currently meeting the ${state.config.targetPercentage}% requirement.`
              : `No subjects are currently at or above ${state.config.targetPercentage}%.`}
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCourseStats.map((s) => {
            const isShort = s.statusLabel === 'Shortage';
            const isBorder = s.statusLabel === 'Borderline';
            const badgeLabel = isShort
              ? `BELOW ${state.config.targetPercentage}%`
              : isBorder
                ? 'BORDERLINE'
                : 'SAFE';
            const badgeCls = isShort
              ? 'bg-rose-500/15 border-rose-500/35 text-rose-600 dark:text-rose-300'
              : isBorder
                ? 'bg-amber-500/15 border-amber-500/35 text-amber-600 dark:text-amber-300'
                : 'bg-emerald-500/15 border-emerald-500/35 text-emerald-600 dark:text-emerald-300';

            return (
              <article
                key={s.course.id}
                className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 ${
                  isShort
                    ? 'border-rose-500/35 bg-rose-50/40 dark:bg-gradient-to-br dark:from-[#211827] dark:to-[#161C2E]'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#161D2F]'
                }`}
              >
                {/* Top Info + Circular Ring */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <p className="text-[11px] font-mono font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {s.course.code} · TARGET {state.config.targetPercentage}%
                    </p>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
                      {s.course.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span
                        className={`px-2 py-0.5 rounded-full border text-[10px] font-bold tracking-wider uppercase ${badgeCls}`}
                      >
                        {badgeLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-300">
                        <Flame className="w-3.5 h-3.5 text-amber-500" />
                        <span>Streak {s.courseStreak}</span>
                      </span>
                    </div>
                  </div>

                  <PercentageRing
                    percentage={s.currentPercent}
                    target={state.config.targetPercentage}
                    size={68}
                    strokeWidth={6}
                    decimals={0}
                    showLabel={false}
                  />
                </div>

                {/* Callout Strip */}
                {isShort ? (
                  <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700 dark:text-rose-200">
                      <Siren className="w-3.5 h-3.5 shrink-0 text-rose-500" />
                      <span>
                        Attend next {s.classesNeededToRecover} to hit{' '}
                        {state.config.targetPercentage}%
                      </span>
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-rose-600 dark:text-rose-300 text-right shrink-0">
                      {!s.isRecoverableInSem
                        ? `Unrecoverable (${s.maxPossiblePercent.toFixed(1)}%)`
                        : `Max ${s.maxPossiblePercent.toFixed(1)}%`}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-xl bg-amber-500/15 border border-amber-500/30 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-300">
                      <Lightbulb className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                      <span>
                        Can bunk {s.bunkBudgetNow}{' '}
                        {s.bunkBudgetNow === 1 ? 'class' : 'classes'} now
                      </span>
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-amber-700 dark:text-amber-200 shrink-0">
                      Sem skips: {s.totalSemBunksLeft}
                    </span>
                  </div>
                )}

                {/* 3-Column Metrics */}
                <div className="grid grid-cols-3 gap-2 pt-0.5">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Attended
                    </p>
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {s.attendedSoFar} / {s.heldSoFar}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Bunked
                    </p>
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {s.absentSoFar}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Remaining
                    </p>
                    <p className="font-mono text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                      {s.remainingClasses}
                    </p>
                  </div>
                </div>

                {/* Card Footer */}
                <div className="pt-2.5 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-slate-500 dark:text-slate-400">
                    Exact: {s.currentPercent.toFixed(2)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenBaseline(s)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Sync ERP Baseline</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
        )}
      </section>
    </div>
  );
};
