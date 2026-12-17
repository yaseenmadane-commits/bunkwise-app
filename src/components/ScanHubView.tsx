import React from 'react';
import { CalendarDays, Camera, CheckCircle2, Sparkles } from 'lucide-react';

interface ScanHubViewProps {
  onOpenTimetableScanner: () => void;
  onOpenCalendarScanner: () => void;
  courseCount: number;
  holidayCount: number;
}

export const ScanHubView: React.FC<ScanHubViewProps> = ({
  onOpenTimetableScanner,
  onOpenCalendarScanner,
  courseCount,
  holidayCount,
}) => {
  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-6 space-y-2">
        <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          AI Photo Scanner
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Upload a clear photo or screenshot of your college weekly timetable or academic holiday calendar. Review every extracted entry before saving.
        </p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white flex items-center justify-center shadow-lg shadow-blue-600/25">
              <Camera className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Scan Timetable Photo
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Extracts subjects, course codes, rooms, lab splits, and Mon–Sat time slots directly from your timetable grid image.
              </p>
            </div>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Currently active: {courseCount} courses tracked
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenTimetableScanner}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-500 text-white text-sm font-semibold hover:opacity-95 min-h-[44px]"
          >
            <Camera className="w-4 h-4" />
            <span>Upload Timetable Photo</span>
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-6 flex flex-col justify-between gap-5">
          <div className="space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-sky-500 text-white flex items-center justify-center shadow-lg shadow-indigo-500/20">
              <CalendarDays className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                Scan Academic Calendar
              </h2>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Extracts semester start/end dates, gazetted holidays, fest days, exam breaks, and Saturday makeup timetable overrides.
              </p>
            </div>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Currently active: {holidayCount} holiday entries
            </p>
          </div>

          <button
            type="button"
            onClick={onOpenCalendarScanner}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500 min-h-[44px]"
          >
            <CalendarDays className="w-4 h-4" />
            <span>Upload Calendar Photo</span>
          </button>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-500">
          <Sparkles className="w-4 h-4" />
          <span>Tips for Crisp Scan Results</span>
        </div>
        <ul className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-600 dark:text-slate-300">
          <li className="flex items-start gap-2 rounded-xl bg-slate-50 dark:bg-[#171E30] p-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>Keep the full Mon–Fri/Sat header row and time column visible without cropping.</span>
          </li>
          <li className="flex items-start gap-2 rounded-xl bg-slate-50 dark:bg-[#171E30] p-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>Hold camera parallel to printed schedules to avoid glare or skewed columns.</span>
          </li>
          <li className="flex items-start gap-2 rounded-xl bg-slate-50 dark:bg-[#171E30] p-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <span>Use the review screen to merge split labs or adjust course codes before applying.</span>
          </li>
        </ul>
      </section>
    </div>
  );
};
