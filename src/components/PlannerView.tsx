import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AppState,
  CourseStats,
  Holiday,
  SemesterConfig,
  SemesterSummary,
  SpecialWorkingDay,
} from '../types/attendance';
import { generateAttendanceReportPDF } from '../utils/pdfReport';
import {
  addDaysToStr,
  addMonthsToStr,
  DAY_FULL_NAMES,
  DAY_NAMES,
  formatLocalDate,
  getEffectiveClassesForDate,
  parseLocalDate,
} from '../utils/attendanceEngine';
import { PWAInstallButton } from './PWAInstallBanner';
import { AttendanceTrendsSection } from './AttendanceTrendsSection';

interface PlannerViewProps {
  state: AppState;
  courseStats: CourseStats[];
  semesterSummary: SemesterSummary;
  todayStr: string;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onUpdateConfig: (config: SemesterConfig) => void;
  onAddHoliday: (holiday: Omit<Holiday, 'id'>) => void;
  onRemoveHoliday: (holidayId: string) => void;
  onAddSpecialWorkingDay: (day: Omit<SpecialWorkingDay, 'id'>) => void;
  onRemoveSpecialWorkingDay: (dayId: string) => void;
  onOpenCalendarScanner: () => void;
  onJumpToDate: (dateStr: string) => void;
  onRemoveOverride: (overrideId: string) => void;
  onRemoveExtra: (extraId: string) => void;
  onImportState: (newState: AppState) => void;
  onResetState: () => void;
}

export const PlannerView: React.FC<PlannerViewProps> = ({
  state,
  courseStats,
  semesterSummary,
  todayStr,
  theme,
  onToggleTheme,
  onUpdateConfig,
  onAddHoliday,
  onRemoveHoliday,
  onAddSpecialWorkingDay,
  onRemoveSpecialWorkingDay,
  onOpenCalendarScanner,
  onJumpToDate,
  onRemoveOverride,
  onRemoveExtra,
  onImportState,
  onResetState,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const todayDate = parseLocalDate(todayStr);
  const [calYear, setCalYear] = useState(todayDate.getFullYear());
  const [calMonth, setCalMonth] = useState(todayDate.getMonth());

  const [holidayTitle, setHolidayTitle] = useState('');
  const [holidayStart, setHolidayStart] = useState(todayStr);
  const [holidayEnd, setHolidayEnd] = useState(todayStr);
  const [holidayKind, setHolidayKind] = useState<'holiday' | 'exam' | 'fest'>(
    'holiday'
  );
  const [specialTitle, setSpecialTitle] = useState('');
  const [specialDate, setSpecialDate] = useState(todayStr);
  const [specialFollowsDow, setSpecialFollowsDow] = useState<number>(1);
  const [confirmReset, setConfirmReset] = useState(false);
  const [prevEndDateBackup, setPrevEndDateBackup] = useState<string | null>(
    null
  );
  const [exceptionTab, setExceptionTab] = useState<'holidays' | 'swaps'>(
    'holidays'
  );
  const [backupNotice, setBackupNotice] = useState<string | null>(null);

  const extendSemesterEnd = (newEnd: string) => {
    if (!newEnd || newEnd < state.config.startDate) return;
    setPrevEndDateBackup(state.config.endDate);
    onUpdateConfig({ ...state.config, endDate: newEnd });
  };

  const calendarDays = useMemo(() => {
    const first = new Date(calYear, calMonth, 1);
    const startPad = first.getDay();
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate();
    const cells: Array<{ dateStr: string | null; dayNum?: number }> = [];
    for (let i = 0; i < startPad; i++) cells.push({ dateStr: null });
    for (let d = 1; d <= daysInMonth; d++) {
      const dt = new Date(calYear, calMonth, d);
      cells.push({ dateStr: formatLocalDate(dt), dayNum: d });
    }
    return cells;
  }, [calYear, calMonth]);

  const monthTitle = new Date(calYear, calMonth, 1).toLocaleDateString(
    undefined,
    { month: 'long', year: 'numeric' }
  );

  const handlePrevMonth = () => {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const toggleWorkingDay = (dow: number) => {
    const exists = state.config.workingDays.includes(dow);
    const next = exists
      ? state.config.workingDays.filter((d) => d !== dow)
      : [...state.config.workingDays, dow].sort();
    onUpdateConfig({ ...state.config, workingDays: next });
  };

  const handleCreateHoliday = (e: React.FormEvent) => {
    e.preventDefault();
    if (!holidayTitle.trim() || !holidayStart) return;
    onAddHoliday({
      title: holidayTitle.trim(),
      startDate: holidayStart,
      endDate: holidayEnd && holidayEnd >= holidayStart ? holidayEnd : holidayStart,
      kind: holidayKind,
    });
    setHolidayTitle('');
  };

  const handleCreateSpecialWorkingDay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!specialTitle.trim() || !specialDate) return;
    onAddSpecialWorkingDay({
      title: specialTitle.trim(),
      date: specialDate,
      followsDayOfWeek: specialFollowsDow,
    });
    setSpecialTitle('');
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bunk-backup-${todayStr}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportJSON = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed && parsed.config && Array.isArray(parsed.courses)) {
          onImportState(parsed as AppState);
          setBackupNotice('Backup restored.');
        } else {
          setBackupNotice('Invalid backup file.');
        }
      } catch {
        setBackupNotice('Could not read JSON file.');
      }
    };
    reader.readAsText(file);
  };

  const courseMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c])),
    [state.courses]
  );

  const scheduleChanges = useMemo(
    () =>
      state.overrides.filter(
        (o) => o.status === 'cancelled' || o.status === 'rescheduled_out'
      ),
    [state.overrides]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Semester Planner & Calendar
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Configure semester dates, holidays, extra working days, and review rescheduled classes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenCalendarScanner}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-500/20 transition-colors min-h-[40px] whitespace-nowrap"
          >
            <CalendarRange className="w-4 h-4" />
            <span>Scan Calendar</span>
          </button>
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
            disabled={courseStats.length === 0}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-[40px] whitespace-nowrap"
          >
            <FileText className="w-4 h-4" />
            <span>Download PDF</span>
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161D] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4" />
                <span>Light</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4" />
                <span>Dark</span>
              </>
            )}
          </button>
          <PWAInstallButton compact />
        </div>
      </div>

      <AttendanceTrendsSection state={state} todayStr={todayStr} />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Monthly Attendance Calendar */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {monthTitle}
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={handlePrevMonth}
                aria-label="Previous month"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNextMonth}
                aria-label="Next month"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {DAY_NAMES.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {calendarDays.map((cell, idx) => {
              if (!cell.dateStr) {
                return <div key={`empty-${idx}`} className="h-14" />;
              }
              const { holiday, specialWorkingDay, classes } =
                getEffectiveClassesForDate(cell.dateStr, state);
              const conducted = classes.filter(
                (c) =>
                  c.status !== 'cancelled' && c.status !== 'rescheduled_out'
              );
              const absents = conducted.filter((c) => c.status === 'absent').length;
              const isToday = cell.dateStr === todayStr;
              const isPastOrToday = cell.dateStr <= todayStr;

              let dayPercentLabel = '';
              let toneClass =
                'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300';

              if (holiday) {
                dayPercentLabel = 'Holiday';
                toneClass =
                  'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
              } else if (conducted.length > 0 && isPastOrToday) {
                const pct = Math.round(
                  ((conducted.length - absents) / conducted.length) * 100
                );
                dayPercentLabel = specialWorkingDay
                  ? `${DAY_NAMES[specialWorkingDay.followsDayOfWeek]} ${pct}%`
                  : `${pct}%`;
                toneClass =
                  absents > 0
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                    : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300';
              } else if (specialWorkingDay) {
                dayPercentLabel = `${DAY_NAMES[specialWorkingDay.followsDayOfWeek]} TT`;
                toneClass =
                  'border-indigo-500/40 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300';
              } else if (conducted.length > 0) {
                dayPercentLabel = `${conducted.length} cls`;
              }

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => onJumpToDate(cell.dateStr!)}
                  title={
                    holiday
                      ? holiday.title
                      : specialWorkingDay
                        ? `${specialWorkingDay.title} (Follows ${DAY_FULL_NAMES[specialWorkingDay.followsDayOfWeek]} timetable)`
                        : undefined
                  }
                  className={`relative h-14 rounded-xl border p-1.5 flex flex-col items-center justify-between transition-colors hover:border-indigo-500 ${toneClass} ${
                    isToday ? 'ring-2 ring-indigo-500' : ''
                  }`}
                >
                  {specialWorkingDay && !holiday && (
                    <span
                      className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-indigo-500"
                      aria-hidden="true"
                    />
                  )}
                  <span className="font-mono text-xs font-bold tabular-nums">
                    {cell.dayNum}
                  </span>
                  {dayPercentLabel && (
                    <span className="font-mono text-[10px] tabular-nums truncate max-w-full">
                      {dayPercentLabel}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500/60" />
              <span>100% Present</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-rose-500/60" />
              <span>Has Absent</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-amber-500/60" />
              <span>Holiday / Break</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500/70" />
              <span>Working Day Swap</span>
            </span>
            <span>Tap any date to edit classes</span>
          </div>
        </section>

        {/* Right: Semester Config + Holidays */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] p-5 space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              Semester Settings
            </h2>

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Semester Label
              </span>
              <input
                type="text"
                value={state.config.name}
                onChange={(e) =>
                  onUpdateConfig({ ...state.config, name: e.target.value })
                }
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Start Date
                </span>
                <input
                  type="date"
                  value={state.config.startDate}
                  onChange={(e) =>
                    onUpdateConfig({
                      ...state.config,
                      startDate: e.target.value,
                    })
                  }
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  End / Closing Date
                </span>
                <input
                  type="date"
                  min={state.config.startDate}
                  value={state.config.endDate}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (next && next >= state.config.startDate) {
                      setPrevEndDateBackup(state.config.endDate);
                      onUpdateConfig({ ...state.config, endDate: next });
                    }
                  }}
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Extend Semester Closing
                </span>
                {prevEndDateBackup && prevEndDateBackup !== state.config.endDate && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateConfig({
                        ...state.config,
                        endDate: prevEndDateBackup,
                      });
                      setPrevEndDateBackup(null);
                    }}
                    className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    Undo ({prevEndDateBackup})
                  </button>
                )}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  {
                    label: '+1 Wk',
                    action: () =>
                      extendSemesterEnd(addDaysToStr(state.config.endDate, 7)),
                  },
                  {
                    label: '+2 Wks',
                    action: () =>
                      extendSemesterEnd(addDaysToStr(state.config.endDate, 14)),
                  },
                  {
                    label: '+1 Mo',
                    action: () =>
                      extendSemesterEnd(addMonthsToStr(state.config.endDate, 1)),
                  },
                  {
                    label: '+2 Mos',
                    action: () =>
                      extendSemesterEnd(addMonthsToStr(state.config.endDate, 2)),
                  },
                ].map((opt) => (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={opt.action}
                    className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Extending automatically adds recurring classes and updates every course&apos;s semester total &amp; bunk budget.
              </p>
            </div>

            <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3.5 py-2.5">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Mandatory Attendance Requirement
              </span>
              <span className="font-mono text-xs font-bold tabular-nums text-indigo-600 dark:text-indigo-400">
                85% · Locked
              </span>
            </div>

            <div>
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block mb-1.5">
                Working Days
              </span>
              <div className="grid grid-cols-7 gap-1">
                {[1, 2, 3, 4, 5, 6, 0].map((dow) => {
                  const active = state.config.workingDays.includes(dow);
                  return (
                    <button
                      key={dow}
                      type="button"
                      onClick={() => toggleWorkingDay(dow)}
                      className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-[#0B0D11] text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {DAY_NAMES[dow]}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Calendar Exceptions: Holidays & Day-Order Swaps in one clean tabbed card */}
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Calendar Exceptions
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {state.holidays.length} off · {state.specialWorkingDays?.length ?? 0} extra
              </span>
            </div>

            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0D11]">
              <button
                type="button"
                onClick={() => setExceptionTab('holidays')}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold min-h-[36px] transition-colors ${
                  exceptionTab === 'holidays'
                    ? 'bg-white dark:bg-[#1C212C] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Holidays & Breaks
              </button>
              <button
                type="button"
                onClick={() => setExceptionTab('swaps')}
                className={`py-1.5 px-2 rounded-lg text-xs font-semibold min-h-[36px] transition-colors ${
                  exceptionTab === 'swaps'
                    ? 'bg-white dark:bg-[#1C212C] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Working Day Swaps
              </button>
            </div>

            {exceptionTab === 'holidays' ? (
              <div className="space-y-3">
                <form onSubmit={handleCreateHoliday} className="space-y-2.5">
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={holidayTitle}
                      onChange={(e) => setHolidayTitle(e.target.value)}
                      placeholder="e.g. Mid-Sem Week"
                      className="col-span-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                    />
                    <select
                      value={holidayKind}
                      onChange={(e) =>
                        setHolidayKind(
                          e.target.value as 'holiday' | 'exam' | 'fest'
                        )
                      }
                      className="col-span-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      <option value="holiday">Holiday</option>
                      <option value="exam">Exams</option>
                      <option value="fest">Fest</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-12 gap-2">
                    <input
                      type="date"
                      value={holidayStart}
                      onChange={(e) => setHolidayStart(e.target.value)}
                      required
                      className="col-span-5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="date"
                      value={holidayEnd}
                      onChange={(e) => setHolidayEnd(e.target.value)}
                      required
                      className="col-span-5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      aria-label="Add holiday"
                      className="col-span-2 min-h-[40px] flex items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-500"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </form>

                {state.holidays.length > 0 && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                    {state.holidays.map((h) => (
                      <div
                        key={h.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {h.title}
                          </p>
                          <p className="font-mono text-slate-500 dark:text-slate-400">
                            {h.startDate === h.endDate
                              ? h.startDate
                              : `${h.startDate} to ${h.endDate}`}{' '}
                            · {h.kind}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveHoliday(h.id)}
                          aria-label={`Remove ${h.title}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add working Saturdays or dates following another weekday&apos;s timetable.
                </p>

                <form onSubmit={handleCreateSpecialWorkingDay} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    value={specialTitle}
                    onChange={(e) => setSpecialTitle(e.target.value)}
                    placeholder="e.g. Working Saturday (Monday Timetable)"
                    className="w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                  />
                  <div className="grid grid-cols-12 gap-2">
                    <input
                      type="date"
                      value={specialDate}
                      onChange={(e) => setSpecialDate(e.target.value)}
                      required
                      className="col-span-5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2 text-xs font-mono text-slate-900 dark:text-slate-100"
                    />
                    <select
                      value={specialFollowsDow}
                      onChange={(e) => setSpecialFollowsDow(Number(e.target.value))}
                      className="col-span-5 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2 text-xs text-slate-900 dark:text-slate-100"
                    >
                      {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                        <option key={d} value={d}>
                          Follows {DAY_FULL_NAMES[d]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="submit"
                      aria-label="Add extra working day"
                      className="col-span-2 min-h-[40px] flex items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-500"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </form>

                {(state.specialWorkingDays?.length ?? 0) > 0 && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                    {state.specialWorkingDays!.map((sp) => (
                      <div
                        key={sp.id}
                        className="py-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {sp.title}
                          </p>
                          <p className="font-mono text-slate-500 dark:text-slate-400">
                            {sp.date} · Follows {DAY_FULL_NAMES[sp.followsDayOfWeek]} timetable
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveSpecialWorkingDay(sp.id)}
                          aria-label={`Remove ${sp.title}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Rescheduled / Cancelled Log + Backup Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] p-5 space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Rescheduled, Cancelled & Extra Classes
          </h2>
          {scheduleChanges.length === 0 && state.extraClasses.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No cancelled or rescheduled classes logged yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
              {scheduleChanges.map((ov) => {
                const c = courseMap.get(ov.courseId);
                return (
                  <div
                    key={ov.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {c?.code || 'Course'} ·{' '}
                        {ov.status === 'cancelled' ? 'Cancelled' : 'Rescheduled'}
                      </p>
                      <p className="font-mono text-slate-500 dark:text-slate-400">
                        {ov.date}
                        {ov.rescheduledToDate
                          ? ` -> ${ov.rescheduledToDate}`
                          : ''}
                        {ov.note ? ` · ${ov.note}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveOverride(ov.id)}
                      className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                    >
                      Restore
                    </button>
                  </div>
                );
              })}
              {state.extraClasses.map((ex) => {
                const c = courseMap.get(ex.courseId);
                return (
                  <div
                    key={ex.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {c?.code || 'Course'} · Extra / Makeup
                      </p>
                      <p className="font-mono text-slate-500 dark:text-slate-400">
                        {ex.date} {ex.startTime}–{ex.endTime}
                        {ex.reason ? ` · ${ex.reason}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveExtra(ex.id)}
                      className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] p-5 space-y-4">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Backup & Reset
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            All attendance records stay saved locally on your device offline. Export a JSON backup before clearing or switching devices.
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportJSON}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
            >
              <Download className="w-4 h-4" />
              <span>Export Backup</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                handleImportJSON(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
            >
              <Upload className="w-4 h-4" />
              <span>Import Backup</span>
            </button>

            {confirmReset ? (
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onResetState();
                    setConfirmReset(false);
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 min-h-[42px]"
                >
                  <span>Confirm Clear All</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-2 rounded-xl text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 min-h-[42px]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Start Fresh</span>
              </button>
            )}
          </div>
          {backupNotice && (
            <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">
              {backupNotice}
            </p>
          )}
        </section>
      </div>
    </div>
  );
};
