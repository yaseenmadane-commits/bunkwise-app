import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarRange,
  Camera,
  Check,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Holiday,
  SemesterConfig,
  SpecialWorkingDay,
} from '../types/attendance';
import { DAY_FULL_NAMES } from '../utils/attendanceEngine';

interface ParsedHolidayDraft {
  title: string;
  startDate: string;
  endDate: string;
  kind: 'holiday' | 'exam' | 'fest';
}

interface ParsedSpecialDayDraft {
  date: string;
  title: string;
  followsDayOfWeek: number;
}

interface CalendarScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: SemesterConfig;
  onApplyCalendar: (payload: {
    semesterName?: string;
    startDate?: string;
    endDate?: string;
    holidays: Holiday[];
    specialWorkingDays: SpecialWorkingDay[];
    replaceExisting: boolean;
  }) => void;
}

export const CalendarScannerModal: React.FC<CalendarScannerModalProps> = ({
  isOpen,
  onClose,
  config,
  onApplyCalendar,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [hint, setHint] = useState('');
  const [replaceExisting, setReplaceExisting] = useState(true);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proxyBlocked, setProxyBlocked] = useState(false);
  const [notes, setNotes] = useState<string | null>(null);

  const [semesterName, setSemesterName] = useState(config.name);
  const [startDate, setStartDate] = useState(config.startDate);
  const [endDate, setEndDate] = useState(config.endDate);
  const [holidays, setHolidays] = useState<ParsedHolidayDraft[]>([]);
  const [specialDays, setSpecialDays] = useState<ParsedSpecialDayDraft[]>([]);
  const [step, setStep] = useState<'upload' | 'review'>('upload');

  if (!isOpen) return null;

  const compressImageIfNeeded = (
    dataUrl: string,
    originalMime: string
  ): Promise<{ dataUrl: string; mimeType: string }> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width <= maxDim && height <= maxDim && dataUrl.length < 350_000) {
          resolve({ dataUrl, mimeType: originalMime || 'image/jpeg' });
          return;
        }
        if (width > height && width > maxDim) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else if (height > maxDim) {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl, mimeType: originalMime || 'image/jpeg' });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', 0.85),
          mimeType: 'image/jpeg',
        });
      };
      img.onerror = () => resolve({ dataUrl, mimeType: originalMime });
      img.src = dataUrl;
    });
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    const isImageExt = /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(file.name);
    if (!file.type.startsWith('image/') && !isImageExt) {
      setError('Please select a PNG, JPG, or WEBP image of your semester calendar.');
      return;
    }
    setError(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const rawUrl = reader.result as string;
      const optimized = await compressImageIfNeeded(rawUrl, file.type);
      setMimeType(optimized.mimeType);
      setImagePreview(optimized.dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!imagePreview) {
      setError('Upload a photo or screenshot of your academic calendar first.');
      return;
    }
    setIsAnalyzing(true);
    setError(null);
    setProxyBlocked(false);
    setNotes(null);

    try {
      let response: Response | null = null;
      let rawBody = '';
      for (let attempt = 0; attempt < 2; attempt++) {
        const t0 = Date.now();
        const controller = new AbortController();
        const abortTimer = setTimeout(() => controller.abort(), 52000);
        try {
          const res = await fetch('/api/parse-academic-calendar', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            signal: controller.signal,
            body: JSON.stringify({
              imageBase64: imagePreview,
              mimeType,
              hint: hint.trim() || undefined,
            }),
          });
          response = res;
          rawBody = await res.text();
          const tookMs = Date.now() - t0;
          if (res.status !== 503 || attempt === 1 || tookMs > 20000) {
            break;
          }
          await new Promise((r) => setTimeout(r, 1500));
        } finally {
          clearTimeout(abortTimer);
        }
      }
      if (!response) {
        throw new Error('Could not connect to calendar scanner service.');
      }
      let data: Record<string, unknown> = {};
      try {
        data = rawBody ? JSON.parse(rawBody) : {};
      } catch {
        const contentType = response.headers.get('content-type') || '';
        const looksLikeHtml =
          contentType.includes('text/html') || /^\s*</.test(rawBody);
        if (response.status === 504 || response.status === 502) {
          throw new Error(
            'The calendar scan timed out on the server. Please tap Extract again.'
          );
        }
        if (looksLikeHtml || response.redirected) {
          setProxyBlocked(true);
          throw new Error(
            'Your embedded preview frame intercepted the scanner API call (likely due to mobile browser third-party cookie restrictions or an expired preview session). Refresh the preview or open the app in a full browser tab.'
          );
        }
        throw new Error(
          `Server returned an unexpected response (${response.status}). Please try again.`
        );
      }
      if (!response.ok) {
        throw new Error(
          typeof data.error === 'string'
            ? data.error
            : 'Could not parse academic calendar.'
        );
      }

      const rawHolidays: ParsedHolidayDraft[] = Array.isArray(data.holidays)
        ? data.holidays.map((h: ParsedHolidayDraft) => ({
            title: String(h.title || 'Holiday').trim(),
            startDate: String(h.startDate || '').slice(0, 10),
            endDate: String(h.endDate || h.startDate || '').slice(0, 10),
            kind:
              h.kind === 'exam' || h.kind === 'fest' ? h.kind : 'holiday',
          }))
        : [];

      const rawSpecials: ParsedSpecialDayDraft[] = Array.isArray(
        data.specialWorkingDays
      )
        ? data.specialWorkingDays.map((s: ParsedSpecialDayDraft) => ({
            date: String(s.date || '').slice(0, 10),
            title: String(s.title || 'Extra Working Day').trim(),
            followsDayOfWeek: Math.max(
              0,
              Math.min(
                6,
                Number.isFinite(Number(s.followsDayOfWeek))
                  ? Number(s.followsDayOfWeek)
                  : 1
              )
            ),
          }))
        : [];

      const extractedStart =
        typeof data.startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.startDate)
          ? data.startDate
          : config.startDate;
      const extractedEnd =
        typeof data.endDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.endDate)
          ? data.endDate
          : config.endDate;

      if (
        rawHolidays.length === 0 &&
        rawSpecials.length === 0 &&
        !data.startDate &&
        !data.endDate
      ) {
        throw new Error(
          typeof data.notes === 'string' && data.notes
            ? data.notes
            : 'No calendar dates or holidays were legible in this image. Try a clearer crop.'
        );
      }

      if (typeof data.semesterName === 'string' && data.semesterName.trim()) {
        setSemesterName(data.semesterName.trim());
      }
      setStartDate(extractedStart);
      setEndDate(extractedEnd);
      setHolidays(rawHolidays.filter((h) => h.startDate));
      setSpecialDays(rawSpecials.filter((s) => s.date));
      setNotes(typeof data.notes === 'string' ? data.notes : null);
      setStep('review');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to process semester calendar.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirm = () => {
    if (startDate && endDate && startDate > endDate) {
      setError('Semester end date must be after start date.');
      return;
    }

    const mappedHolidays: Holiday[] = holidays
      .filter((h) => h.startDate && h.title.trim())
      .map((h, idx) => ({
        id: `hol-scan-${Date.now()}-${idx}`,
        title: h.title.trim(),
        startDate: h.startDate,
        endDate: h.endDate && h.endDate >= h.startDate ? h.endDate : h.startDate,
        kind: h.kind,
      }));

    const mappedSpecials: SpecialWorkingDay[] = specialDays
      .filter((s) => s.date && s.title.trim())
      .map((s, idx) => ({
        id: `sp-scan-${Date.now()}-${idx}`,
        date: s.date,
        title: s.title.trim(),
        followsDayOfWeek: s.followsDayOfWeek,
      }));

    onApplyCalendar({
      semesterName: semesterName.trim() || undefined,
      startDate,
      endDate,
      holidays: mappedHolidays,
      specialWorkingDays: mappedSpecials,
      replaceExisting,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm md:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {step === 'upload'
                ? 'Scan Semester Calendar'
                : 'Review Holidays & Extra Working Days'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {step === 'upload'
                ? 'Upload your college academic calendar to extract holidays, exam weeks, fests, and working Saturdays.'
                : `${holidays.length} holidays/breaks and ${specialDays.length} extra working days detected.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calendar scanner"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="flex flex-col gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-sm text-rose-700 dark:text-rose-300">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {proxyBlocked && typeof window !== 'undefined' && (
                <div className="pl-6">
                  <a
                    href={window.location.origin}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    Open App in Full Browser Tab
                  </a>
                </div>
              )}
            </div>
          )}

          {step === 'upload' ? (
            <>
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleFileChange(e.dataTransfer.files?.[0]);
                }}
                className="rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-[#0B0D11]/70 p-6 text-center transition-colors"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                />

                {imagePreview ? (
                  <div className="space-y-4">
                    <img
                      src={imagePreview}
                      alt="Uploaded academic calendar preview"
                      className="max-h-64 mx-auto rounded-xl border border-slate-200 dark:border-slate-800 object-contain"
                    />
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Choose Different Image
                      </button>
                      <button
                        type="button"
                        onClick={() => setImagePreview(null)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline min-h-[40px]"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="py-5 space-y-3">
                    <div className="w-12 h-12 mx-auto rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <ImagePlus className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Upload your college academic calendar photo
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        Automatically detects semester start/end dates, public holidays, exam breaks, college fests, and working Saturdays with day-order swaps.
                      </p>
                    </div>
                    <div className="pt-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90 min-h-[44px]"
                      >
                        <Camera className="w-4 h-4" />
                        Upload / Take Photo
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Optional Hint (e.g. "B.Tech Odd Sem 2026 only" or "Ignore PG events")
                </span>
                <input
                  type="text"
                  value={hint}
                  onChange={(e) => setHint(e.target.value)}
                  placeholder="e.g. Extract only UG semester dates and declared holidays"
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </label>

              <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="w-4 h-4 rounded accent-indigo-600"
                />
                <span>Replace existing holidays and extra working days</span>
              </label>
            </>
          ) : (
            <div className="space-y-5">
              {notes && (
                <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3 text-xs text-indigo-800 dark:text-indigo-200">
                  {notes}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Semester Name
                  </span>
                  <input
                    type="text"
                    value={semesterName}
                    onChange={(e) => setSemesterName(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-xs text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Start Date
                  </span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    End Date
                  </span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              {/* Holidays & Breaks */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Holidays, Exam Breaks & Fests ({holidays.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setHolidays((prev) => [
                        ...prev,
                        {
                          title: 'Holiday',
                          startDate,
                          endDate: startDate,
                          kind: 'holiday',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline min-h-[34px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Holiday
                  </button>
                </div>

                {holidays.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No holidays detected.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {holidays.map((h, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D11]"
                      >
                        <input
                          type="text"
                          value={h.title}
                          onChange={(e) =>
                            setHolidays((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, title: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="col-span-4 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161D] px-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="date"
                          value={h.startDate}
                          onChange={(e) =>
                            setHolidays((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, startDate: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="col-span-3 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161D] px-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="date"
                          value={h.endDate}
                          onChange={(e) =>
                            setHolidays((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, endDate: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="col-span-3 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161D] px-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                        />
                        <select
                          value={h.kind}
                          onChange={(e) =>
                            setHolidays((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      kind: e.target.value as
                                        | 'holiday'
                                        | 'exam'
                                        | 'fest',
                                    }
                                  : item
                              )
                            )
                          }
                          className="col-span-1 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161D] px-1 text-[11px] text-slate-900 dark:text-slate-100"
                        >
                          <option value="holiday">Hol</option>
                          <option value="exam">Exam</option>
                          <option value="fest">Fest</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setHolidays((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          aria-label="Remove holiday"
                          className="col-span-1 min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Extra Working Days / Day-Order Swaps */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Extra Working Days & Day-Order Swaps ({specialDays.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() =>
                      setSpecialDays((prev) => [
                        ...prev,
                        {
                          date: startDate,
                          title: 'Working Saturday',
                          followsDayOfWeek: 1,
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline min-h-[34px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Working Day
                  </button>
                </div>

                {specialDays.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No extra working days or timetable day-order swaps detected.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {specialDays.map((sp, idx) => (
                      <div
                        key={idx}
                        className="grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D11]"
                      >
                        <input
                          type="text"
                          value={sp.title}
                          onChange={(e) =>
                            setSpecialDays((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, title: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="col-span-4 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161D] px-2 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="date"
                          value={sp.date}
                          onChange={(e) =>
                            setSpecialDays((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? { ...item, date: e.target.value }
                                  : item
                              )
                            )
                          }
                          className="col-span-4 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161D] px-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                        />
                        <select
                          value={sp.followsDayOfWeek}
                          onChange={(e) =>
                            setSpecialDays((prev) =>
                              prev.map((item, i) =>
                                i === idx
                                  ? {
                                      ...item,
                                      followsDayOfWeek: Number(e.target.value),
                                    }
                                  : item
                              )
                            )
                          }
                          className="col-span-3 min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161D] px-1.5 text-xs text-slate-900 dark:text-slate-100"
                        >
                          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                            <option key={d} value={d}>
                              {DAY_FULL_NAMES[d]} TT
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            setSpecialDays((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          aria-label="Remove working day"
                          className="col-span-1 min-h-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0D11]/70">
          {step === 'upload' ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 min-h-[44px]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!imagePreview || isAnalyzing}
                onClick={handleAnalyze}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-[44px]"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Reading Calendar...</span>
                  </>
                ) : (
                  <>
                    <CalendarRange className="w-4 h-4" />
                    <span>Extract Holidays & Extras</span>
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setStep('upload')}
                className="px-4 py-2 text-sm font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 min-h-[44px]"
              >
                Back to Photo
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl bg-emerald-600 text-white hover:bg-emerald-500 transition-colors min-h-[44px]"
              >
                <Check className="w-4 h-4" />
                <span>Apply Calendar</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
