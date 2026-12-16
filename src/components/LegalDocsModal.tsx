import React from 'react';
import { FileText, Info, Mail, ShieldCheck, X } from 'lucide-react';

export type LegalDocTab = 'about' | 'privacy' | 'terms' | 'contact';

interface LegalDocsModalProps {
  activeDoc: LegalDocTab | null;
  onSelectDoc: (tab: LegalDocTab) => void;
  onClose: () => void;
}

export const LegalDocsModal: React.FC<LegalDocsModalProps> = ({
  activeDoc,
  onSelectDoc,
  onClose,
}) => {
  if (!activeDoc) return null;

  const tabs: Array<{ id: LegalDocTab; label: string; icon: typeof Info }> = [
    { id: 'about', label: 'About', icon: Info },
    { id: 'privacy', label: 'Privacy Policy', icon: ShieldCheck },
    { id: 'terms', label: 'Terms of Use', icon: FileText },
    { id: 'contact', label: 'Contact', icon: Mail },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="BunkWise Legal and Info"
    >
      <div className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131826] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-rose-500 via-fuchsia-500 to-amber-400 flex items-center justify-center text-white text-[11px] font-bold">
              85%
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                BunkWise Information &amp; Policies
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Transparency, Privacy &amp; Ad Disclosure
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 px-5 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0D1221]">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeDoc === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectDoc(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {activeDoc === 'about' && (
            <>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                About BunkWise
              </h3>
              <p>
                BunkWise is a free smart attendance and bunk-planning web app designed for
                engineering and university students. It automatically tracks your 85%
                per-course attendance criteria using an auto-present daily workflow—so you
                only tap when you skip a class, get OD/medical leave, cancel, or reschedule.
              </p>
              <p>
                With built-in AI timetable and academic calendar photo scanning, BunkWise
                helps you set up an entire semester schedule in seconds and simulate future
                bunks safely before missing lectures or labs.
              </p>
            </>
          )}

          {activeDoc === 'privacy' && (
            <>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Privacy Policy
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Effective Date: December 2026
              </p>

              <div className="space-y-2">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  1. Information We Collect &amp; Store
                </h4>
                <p>
                  When you use BunkWise without signing in, your timetable, courses, and
                  attendance records stay strictly in your browser&apos;s local storage on
                  your device.
                </p>
                <p>
                  If you choose to sign in with Google (powered by Google Firebase
                  Authentication), we receive your basic profile information (name, email
                  address, and profile photo URL) solely to identify your account and sync
                  your semester attendance data privately in Google Cloud Firestore. We
                  never access your Google Drive, Gmail, or passwords, and other users
                  cannot view your attendance records.
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  2. AI Timetable &amp; Calendar Scanning
                </h4>
                <p>
                  When you upload a timetable or academic calendar photo, the image is
                  transmitted securely over HTTPS to our server endpoint solely to extract
                  your schedule via Google Gemini Vision API. Uploaded images are not
                  publicly displayed or sold.
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  3. Advertising, Cookies &amp; Third-Party Partners
                </h4>
                <p>
                  BunkWise may display sponsored student offers, affiliate partner links,
                  or third-party advertisements (including Google AdSense). Third-party
                  vendors, including Google, may use cookies or web beacons to serve ads
                  based on a user&apos;s prior visits to this website or other websites on
                  the internet.
                </p>
                <p>
                  Google&apos;s use of advertising cookies enables it and its partners to
                  serve relevant ads. You may opt out of personalized advertising anytime by
                  visiting{' '}
                  <a
                    href="https://adssettings.google.com"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-500 hover:underline font-medium"
                  >
                    Google Ads Settings
                  </a>{' '}
                  or reviewing{' '}
                  <a
                    href="https://policies.google.com/technologies/ads"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-indigo-500 hover:underline font-medium"
                  >
                    How Google uses data when you use partner sites
                  </a>
                  .
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-slate-900 dark:text-white">
                  4. Data Deletion &amp; Control
                </h4>
                <p>
                  You can export a backup or reset your workspace anytime inside Settings.
                  To request permanent deletion of your signed-in cloud record, contact{' '}
                  <a
                    href="mailto:yaseenmadane@gmail.com"
                    className="text-indigo-500 hover:underline font-medium"
                  >
                    yaseenmadane@gmail.com
                  </a>
                  .
                </p>
              </div>
            </>
          )}

          {activeDoc === 'terms' && (
            <>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Terms of Use &amp; Academic Disclaimer
              </h3>
              <p>
                BunkWise is provided as a personal planning and attendance calculation
                assistant. While calculations follow standard attendance formulas, final
                attendance eligibility, detention rules, medical leave approvals, and lab
                weightings are determined exclusively by your college or university ERP
                portal.
              </p>
              <p>
                Always double-check your official institutional attendance portal before
                making critical attendance decisions. BunkWise is not responsible for
                discrepancies caused by unrecorded college notices, timetable changes, or
                AI photo scan misreads.
              </p>
            </>
          )}

          {activeDoc === 'contact' && (
            <>
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                Contact Us
              </h3>
              <p>
                Have feedback, found a timetable scan issue, want to request account data
                deletion, or interested in student sponsorships? Reach out directly:
              </p>
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F1A] p-4 space-y-1.5">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Developer &amp; Support Email
                </div>
                <a
                  href="mailto:yaseenmadane@gmail.com"
                  className="text-base font-semibold text-indigo-500 hover:underline"
                >
                  yaseenmadane@gmail.com
                </a>
                <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
                  Maintained for BunkWise student users.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
