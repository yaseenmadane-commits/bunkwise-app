import React, { useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { Course, CourseStats } from '../types/attendance';
import { addDaysToStr } from '../utils/attendanceEngine';

interface SyncBaselineModalProps {
  courseStats: CourseStats | null;
  todayStr: string;
  onClose: () => void;
  onSaveBaseline: (course: Course, attended: number, held: number, asOfDate: string) => void;
  onClearBaseline: (course: Course) => void;
}

export const SyncBaselineModal: React.FC<SyncBaselineModalProps> = ({
  courseStats,
  todayStr,
  onClose,
  onSaveBaseline,
  onClearBaseline,
}) => {
  const [attended, setAttended] = useState(
    courseStats ? String(courseStats.attendedSoFar) : '0'
  );
  const [held, setHeld] = useState(
    courseStats ? String(courseStats.heldSoFar) : '0'
  );
  const [asOfDate, setAsOfDate] = useState(
    courseStats?.course.baseline?.asOfDate || addDaysToStr(todayStr, -1)
  );
  const [error, setError] = useState<string | null>(null);

  if (!courseStats) return null;
  const { course } = courseStats;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const attNum = Math.max(0, Math.round(Number(attended)));
    const heldNum = Math.max(0, Math.round(Number(held)));
    if (!Number.isFinite(attNum) || !Number.isFinite(heldNum)) {
      setError('Enter valid whole numbers.');
      return;
    }
    if (attNum > heldNum) {
      setError('Attended classes cannot exceed total held classes.');
      return;
    }
    onSaveBaseline(course, attNum, heldNum, asOfDate || addDaysToStr(todayStr, -1));
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm md:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#131826] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-white truncate">
              Sync ERP Baseline · {course.code}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {course.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close baseline modal"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Enter your exact Attended and Held numbers from your college ERP portal up to the cutoff date. New classes after that date track automatically on top.
          </p>

          {error && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-xl px-3 py-2">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                ERP Attended
              </span>
              <input
                type="number"
                min={0}
                value={attended}
                onChange={(e) => setAttended(e.target.value)}
                required
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-sm font-mono font-bold text-slate-900 dark:text-white"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                ERP Total Held
              </span>
              <input
                type="number"
                min={0}
                value={held}
                onChange={(e) => setHeld(e.target.value)}
                required
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-sm font-mono font-bold text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Cutoff Date (classes through this date use ERP count)
            </span>
            <input
              type="date"
              value={asOfDate}
              onChange={(e) => setAsOfDate(e.target.value)}
              required
              className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-xs font-mono text-slate-900 dark:text-white"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {course.baseline ? (
              <button
                type="button"
                onClick={() => {
                  onClearBaseline(course);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 min-h-[40px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Clear Baseline</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 min-h-[42px]"
              >
                Save Baseline
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
