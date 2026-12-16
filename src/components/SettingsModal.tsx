import React, { useRef, useState } from 'react';
import {
  Cloud,
  Download,
  FileText,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  Sparkles,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  AppState,
  CourseStats,
  SemesterConfig,
  SemesterSummary,
} from '../types/attendance';
import { addDaysToStr, addMonthsToStr, DAY_NAMES } from '../utils/attendanceEngine';
import { generateAttendanceReportPDF } from '../utils/pdfReport';
import { PWAInstallButton } from './PWAInstallBanner';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  state: AppState;
  courseStats: CourseStats[];
  semesterSummary: SemesterSummary;
  todayStr: string;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  onUpdateConfig: (config: SemesterConfig) => void;
  onImportState: (newState: AppState) => void;
  onResetState: () => void;
  onLoadDemo: () => void;
  user?: User | null;
  cloudSyncStatus?: 'local' | 'syncing' | 'synced' | 'error';
  isSigningIn?: boolean;
  onSignInGoogle?: () => void;
  onSignOutGoogle?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  state,
  courseStats,
  semesterSummary,
  todayStr,
  theme,
  onToggleTheme,
  onUpdateConfig,
  onImportState,
  onResetState,
  onLoadDemo,
  user,
  cloudSyncStatus = 'local',
  isSigningIn = false,
  onSignInGoogle,
  onSignOutGoogle,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  if (!isOpen) return null;

  const toggleWorkingDay = (dow: number) => {
    const exists = state.config.workingDays.includes(dow);
    const next = exists
      ? state.config.workingDays.filter((d) => d !== dow)
      : [...state.config.workingDays, dow].sort();
    onUpdateConfig({ ...state.config, workingDays: next });
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bunkwise-backup-${todayStr}.json`;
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
          setNotice('Backup restored cleanly.');
        } else {
          setNotice('Invalid JSON backup structure.');
        }
      } catch {
        setNotice('Could not read JSON file.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm md:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#131826] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Semester Dates, Backup & Settings
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Mandatory 85% per course · Offline local storage
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Cloud Sync & Google Account */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B0F1A] p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-500 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                  {user
                    ? user.displayName || user.email
                    : 'Sign in to sync across devices'}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user
                    ? cloudSyncStatus === 'syncing'
                      ? 'Syncing to your cloud account...'
                      : cloudSyncStatus === 'error'
                        ? 'Cloud sync paused (saved locally)'
                        : `${user.email} · Saved to cloud`
                    : 'Currently saved locally on this browser only'}
                </p>
              </div>
            </div>
            {user ? (
              <button
                type="button"
                onClick={onSignOutGoogle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isSigningIn}
                onClick={onSignInGoogle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 disabled:opacity-60 shrink-0"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{isSigningIn ? 'Signing in...' : 'Google Sign-In'}</span>
              </button>
            )}
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Semester Name
            </span>
            <input
              type="text"
              value={state.config.name}
              onChange={(e) =>
                onUpdateConfig({ ...state.config, name: e.target.value })
              }
              className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-sm text-slate-900 dark:text-white"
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
                  onUpdateConfig({ ...state.config, startDate: e.target.value })
                }
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-xs font-mono text-slate-900 dark:text-white"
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
                  const val = e.target.value;
                  if (val && val >= state.config.startDate) {
                    onUpdateConfig({ ...state.config, endDate: val });
                  }
                }}
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] px-3 text-xs font-mono text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400 block">
              Quick Extend Semester End Date
            </span>
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: '+1 Wk', date: addDaysToStr(state.config.endDate, 7) },
                { label: '+2 Wks', date: addDaysToStr(state.config.endDate, 14) },
                { label: '+1 Mo', date: addMonthsToStr(state.config.endDate, 1) },
                { label: '+2 Mos', date: addMonthsToStr(state.config.endDate, 2) },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ ...state.config, endDate: opt.date })
                  }
                  className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500"
                >
                  {opt.label}
                </button>
              ))}
            </div>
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
                        : 'bg-slate-100 dark:bg-[#0B0F1A] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {DAY_NAMES[dow]}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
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
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 disabled:opacity-50 min-h-[40px]"
            >
              <FileText className="w-4 h-4" />
              <span>Print / Save PDF</span>
            </button>

            <PWAInstallButton compact />
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleExportJSON}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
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
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
            </button>

            <button
              type="button"
              onClick={() => {
                onLoadDemo();
                setNotice('CSE Sem 5 Demo loaded.');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-amber-600 dark:text-amber-300 hover:bg-amber-500/10 min-h-[40px]"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Load Demo</span>
            </button>

            {confirmReset ? (
              <button
                type="button"
                onClick={() => {
                  onResetState();
                  setConfirmReset(false);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 min-h-[40px]"
              >
                <span>Confirm Fresh Start</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 min-h-[40px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Fresh Start</span>
              </button>
            )}
          </div>

          {notice && (
            <p className="text-xs font-medium text-indigo-500 dark:text-indigo-400">
              {notice}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
