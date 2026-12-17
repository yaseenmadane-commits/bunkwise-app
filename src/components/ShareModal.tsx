import React, { useState } from 'react';
import { Check, Copy, Share2, X } from 'lucide-react';
import { CourseStats, SemesterSummary } from '../types/attendance';

interface ShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  semesterName: string;
  semesterSummary: SemesterSummary;
  courseStats: CourseStats[];
}

export const ShareModal: React.FC<ShareModalProps> = ({
  isOpen,
  onClose,
  semesterName,
  semesterSummary,
  courseStats,
}) => {
  const [copiedType, setCopiedType] = useState<'link' | 'summary' | null>(null);

  if (!isOpen) return null;

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const summaryLines = [
    `BunkWise — ${semesterName}`,
    `Subjects Meeting 85%: ${semesterSummary.coursesMeetingTarget}/${semesterSummary.totalCourses} (independent per subject)`,
    ...courseStats.map(
      (s) =>
        `• ${s.course.code}: ${s.currentPercent.toFixed(1)}% (${s.attendedSoFar}/${s.heldSoFar}) — ${
          s.statusLabel === 'Shortage'
            ? `Need next ${s.classesNeededToRecover} for 85%`
            : `Can bunk ${s.bunkBudgetNow} now`
        }`
    ),
    `\nTrack yours at ${shareUrl}`,
  ].join('\n');

  const copyText = async (text: string, type: 'link' | 'summary') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'BunkWise — 85% Smart Bunk & Attendance',
          text: `Track your 85% per-course attendance and safe bunks with BunkWise!`,
          url: shareUrl,
        });
      } catch {
        // user cancelled share
      }
    } else {
      await copyText(shareUrl, 'link');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm md:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#131826] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Share With Friends
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Send BunkWise link or your live attendance status
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0F1A] p-3 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-pre-line max-h-48 overflow-y-auto">
            {summaryLines}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => copyText(shareUrl, 'link')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
            >
              {copiedType === 'link' ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500" />
                  <span>Link Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy App Link</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => copyText(summaryLines, 'summary')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
            >
              {copiedType === 'summary' ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500" />
                  <span>Copied Status</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Summary</span>
                </>
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={handleNativeShare}
            className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-500 to-cyan-500 text-white text-sm font-semibold hover:opacity-95 min-h-[44px]"
          >
            <Share2 className="w-4 h-4" />
            <span>Share App With Classmates</span>
          </button>
        </div>
      </div>
    </div>
  );
};
