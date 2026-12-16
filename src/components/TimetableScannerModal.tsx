import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  Camera,
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ClassType, Course, SemesterConfig, TimetableSlot } from '../types/attendance';
import { COURSE_PALETTE } from '../data/sampleSemester';
import { DAY_FULL_NAMES, DAY_NAMES } from '../utils/attendanceEngine';

interface ParsedCourseDraft {
  tempId: string;
  code: string;
  name: string;
  type: ClassType;
  room?: string;
  instructor?: string;
  groupOptions?: string[];
  defaultDayName?: string;
  defaultDayCode?: string;
}

interface ParsedSlotDraft {
  courseCode: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  room?: string;
  type: ClassType;
}

interface TimetableScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: SemesterConfig;
  onApplyTimetable: (payload: {
    courses: Course[];
    slots: TimetableSlot[];
    startDate: string;
    endDate: string;
    targetPercentage: number;
    replaceExisting: boolean;
  }) => void;
}

export const TimetableScannerModal: React.FC<TimetableScannerModalProps> = ({
  isOpen,
  onClose,
  config,
  onApplyTimetable,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/jpeg');
  const [startDate, setStartDate] = useState(config.startDate);
  const [endDate, setEndDate] = useState(config.endDate);
  const targetPercentage = 85;

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proxyBlocked, setProxyBlocked] = useState(false);
  const [notes, setNotes] = useState<string | null>(null);
  const [parsedCourses, setParsedCourses] = useState<ParsedCourseDraft[]>([]);
  const [parsedSlots, setParsedSlots] = useState<ParsedSlotDraft[]>([]);
  const [step, setStep] = useState<'upload' | 'review'>('upload');
  const [showPhotoInReview, setShowPhotoInReview] = useState(true);
  const [lowResWarning, setLowResWarning] = useState<string | null>(null);

  if (!isOpen) return null;

  const compressImageIfNeeded = (
    dataUrl: string,
    originalMime: string
  ): Promise<{ dataUrl: string; mimeType: string; width: number; height: number }> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const origW = img.width;
        const origH = img.height;
        const maxDim = 1400;
        let { width, height } = img;
        if (width <= maxDim && height <= maxDim && dataUrl.length < 350_000) {
          resolve({
            dataUrl,
            mimeType: originalMime || 'image/jpeg',
            width: origW,
            height: origH,
          });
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
          resolve({
            dataUrl,
            mimeType: originalMime || 'image/jpeg',
            width: origW,
            height: origH,
          });
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.85);
        resolve({
          dataUrl: compressed,
          mimeType: 'image/jpeg',
          width: origW,
          height: origH,
        });
      };
      img.onerror = () =>
        resolve({
          dataUrl,
          mimeType: originalMime || 'image/jpeg',
          width: 0,
          height: 0,
        });
      img.src = dataUrl;
    });
  };

  const handleFileChange = (file: File | undefined) => {
    if (!file) return;
    const isImageExt = /\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(file.name);
    if (!file.type.startsWith('image/') && !isImageExt) {
      setError('Please select a PNG, JPG, or WEBP image of your timetable.');
      return;
    }
    setError(null);

    const reader = new FileReader();
    reader.onload = async () => {
      const rawUrl = reader.result as string;
      const inferredMime = file.type || 'image/jpeg';
      const optimized = await compressImageIfNeeded(rawUrl, inferredMime);
      setMimeType(optimized.mimeType);
      setImagePreview(optimized.dataUrl);
      if (optimized.width > 0 && (optimized.width < 550 || optimized.height < 350)) {
        setLowResWarning(
          `Image is low resolution (${optimized.width}×${optimized.height}px). If cell text looks blurry, upload a sharper screenshot for best accuracy.`
        );
      } else {
        setLowResWarning(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!imagePreview) {
      setError('Upload or capture a timetable photo first.');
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
          const res = await fetch('/api/parse-timetable', {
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
        throw new Error('Could not connect to scanner service.');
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
            'The scan request timed out on the server. Please crop slightly tighter or tap Extract again.'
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
            : 'Could not parse timetable image.'
        );
      }

      const rawCourses: ParsedCourseDraft[] = Array.isArray(data.courses)
        ? data.courses.map((c: Omit<ParsedCourseDraft, 'tempId'>, idx: number) => {
            const code = String(c.code || 'COURSE').trim().toUpperCase();
            const name = String(c.name || c.code || 'Untitled Course').trim();
            const groupOptions = Array.isArray(c.groupOptions)
              ? c.groupOptions.map((g) => String(g).trim()).filter(Boolean)
              : undefined;
            return {
              tempId: `draft-${Date.now()}-${idx}`,
              code,
              name,
              type:
                c.type === 'Lab' || c.type === 'Tutorial' ? c.type : 'Lecture',
              room: c.room ? String(c.room).trim() : '',
              instructor: c.instructor ? String(c.instructor).trim() : '',
              groupOptions:
                groupOptions && groupOptions.length > 0
                  ? groupOptions
                  : undefined,
              defaultDayName: name,
              defaultDayCode: code,
            };
          })
        : [];

      const compactCode = (val: string) =>
        String(val || '')
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '');

      const normalizeTime = (raw: string, fallback: string): string => {
        const m = String(raw || '').trim().toUpperCase().match(/(\d{1,2})[:.](\d{2})\s*(AM|PM)?/);
        if (!m) return fallback;
        let hh = Number(m[1]);
        const mm = Number(m[2]);
        const mer = m[3];
        if (mer === 'PM' && hh < 12) hh += 12;
        else if (mer === 'AM' && hh === 12) hh = 0;
        else if (!mer && hh >= 1 && hh <= 6) hh += 12;
        return `${String(Math.min(23, Math.max(0, hh))).padStart(2, '0')}:${String(Math.min(59, Math.max(0, mm))).padStart(2, '0')}`;
      };

      const rawSlots: ParsedSlotDraft[] = Array.isArray(data.slots)
        ? data.slots.map((s: ParsedSlotDraft) => {
            const rawDow = Number(s.dayOfWeek);
            const sc = String(s.courseCode || '').trim().toUpperCase();
            const compactSc = compactCode(sc);
            const matchedCourse = rawCourses.find((c) => {
              return (
                c.code === sc ||
                compactCode(c.code) === compactSc ||
                c.name.toUpperCase() === sc ||
                compactCode(c.name) === compactSc ||
                c.name.toUpperCase().includes(`(${sc})`)
              );
            });
            return {
              courseCode: matchedCourse ? matchedCourse.code : sc,
              dayOfWeek: Number.isFinite(rawDow)
                ? Math.max(0, Math.min(6, rawDow))
                : 1,
              startTime: normalizeTime(s.startTime, '09:00'),
              endTime: normalizeTime(s.endTime, '10:00'),
              room: s.room ? String(s.room).trim() : '',
              type:
                s.type === 'Lab' || s.type === 'Tutorial' ? s.type : 'Lecture',
            };
          })
        : [];

      const daySortOrder = (dow: number) => (dow === 0 ? 7 : dow);
      rawSlots.sort(
        (a, b) =>
          daySortOrder(a.dayOfWeek) - daySortOrder(b.dayOfWeek) ||
          a.startTime.localeCompare(b.startTime)
      );

      if (rawCourses.length === 0 && rawSlots.length === 0) {
        throw new Error(
          typeof data.notes === 'string' && data.notes
            ? data.notes
            : 'No classes were detected in this image. Try a clearer crop of the timetable grid.'
        );
      }

      if (
        typeof data.semesterStartDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(data.semesterStartDate)
      ) {
        setStartDate(data.semesterStartDate);
      }
      if (
        typeof data.semesterEndDate === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(data.semesterEndDate)
      ) {
        setEndDate(data.semesterEndDate);
      }

      setParsedCourses(rawCourses);
      setParsedSlots(rawSlots);
      setNotes(typeof data.notes === 'string' ? data.notes : null);
      setStep('review');
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to process timetable photo.'
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirm = () => {
    if (startDate > endDate) {
      setError('Semester end date must be after start date.');
      return;
    }

    const courseIdByCode = new Map<string, string>();
    const newCourses: Course[] = parsedCourses.map((c, idx) => {
      const id = `course-${Date.now()}-${idx}`;
      courseIdByCode.set(c.code.toUpperCase(), id);
      return {
        id,
        code: c.code,
        name: c.name,
        type: c.type,
        color: COURSE_PALETTE[idx % COURSE_PALETTE.length],
        room: c.room || undefined,
        instructor: c.instructor || undefined,
        weightPerClass: c.type === 'Lab' ? 2 : 1,
      };
    });

    // Ensure every slot references a valid course
    const newSlots: TimetableSlot[] = [];
    parsedSlots.forEach((s, idx) => {
      const upperSlotCode = s.courseCode.toUpperCase();
      let courseId = courseIdByCode.get(upperSlotCode);
      if (!courseId && upperSlotCode) {
        const fuzzy = newCourses.find(
          (c) =>
            c.name.toUpperCase() === upperSlotCode ||
            c.name.toUpperCase().includes(`(${upperSlotCode})`)
        );
        if (fuzzy) courseId = fuzzy.id;
      }
      if (!courseId && s.courseCode) {
        const autoId = `course-extra-${Date.now()}-${idx}`;
        courseIdByCode.set(upperSlotCode, autoId);
        newCourses.push({
          id: autoId,
          code: s.courseCode,
          name: s.courseCode,
          type: s.type,
          color: COURSE_PALETTE[newCourses.length % COURSE_PALETTE.length],
          room: s.room || undefined,
          weightPerClass: s.type === 'Lab' ? 2 : 1,
        });
        courseId = autoId;
      }
      if (!courseId) return;
      newSlots.push({
        id: `slot-${Date.now()}-${idx}`,
        courseId,
        dayOfWeek: s.dayOfWeek,
        startTime: s.startTime,
        endTime: s.endTime,
        room: s.room || undefined,
        type: s.type,
      });
    });

    onApplyTimetable({
      courses: newCourses,
      slots: newSlots,
      startDate,
      endDate,
      targetPercentage,
      replaceExisting: true,
    });
    onClose();
  };

  const addManualCourse = () => {
    let counter = parsedCourses.length + 1;
    let candidate = `SUB${counter}`;
    const existingCodes = new Set(parsedCourses.map((c) => c.code.toUpperCase()));
    while (existingCodes.has(candidate)) {
      counter += 1;
      candidate = `SUB${counter}`;
    }
    setParsedCourses((prev) => [
      ...prev,
      {
        tempId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        code: candidate,
        name: 'New Course',
        type: 'Lecture',
        room: '',
      },
    ]);
  };

  const removeCourse = (index: number) => {
    const target = parsedCourses[index];
    setParsedCourses((prev) => prev.filter((_, i) => i !== index));
    if (target) {
      setParsedSlots((prev) =>
        prev.filter((s) => s.courseCode.toUpperCase() !== target.code.toUpperCase())
      );
    }
  };

  const removeSlot = (index: number) => {
    setParsedSlots((prev) => prev.filter((_, i) => i !== index));
  };

  const addManualSlot = (dayOfWeek = 1) => {
    let defaultCourse = parsedCourses[0];
    if (!defaultCourse) {
      defaultCourse = {
        tempId: `draft-${Date.now()}`,
        code: 'SUB1',
        name: 'New Course',
        type: 'Lecture',
        room: '',
      };
      setParsedCourses([defaultCourse]);
    }
    setParsedSlots((prev) => [
      ...prev,
      {
        courseCode: defaultCourse.code,
        dayOfWeek,
        startTime: '09:00',
        endTime: '10:00',
        room: defaultCourse.room || '',
        type: defaultCourse.type,
      },
    ]);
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
                ? 'Scan Timetable Photo'
                : 'Review Extracted Schedule'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {step === 'upload'
                ? 'Upload your timetable screenshot or photo and set semester dates to calculate total classes.'
                : `${parsedCourses.length} courses and ${parsedSlots.length} weekly slots detected. Edit anything before saving.`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close scanner"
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
                      alt="Uploaded timetable preview"
                      className="max-h-64 mx-auto rounded-xl border border-slate-200 dark:border-slate-800 object-contain"
                    />
                    <div className="flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[40px]"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        Choose Different Photo
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setImagePreview(null);
                          setLowResWarning(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline min-h-[40px]"
                      >
                        Remove
                      </button>
                    </div>
                    {lowResWarning && (
                      <p className="text-xs text-amber-700 dark:text-amber-300">
                        {lowResWarning}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="py-6 space-y-3">
                    <div className="w-12 h-12 mx-auto rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                      <ImagePlus className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Upload your timetable photo or screenshot
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                        You can review and change dates, courses, split labs, and slots right after scanning.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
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
            </>
          ) : (
            <div className="space-y-5">
              {notes && (
                <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-3 text-xs text-indigo-800 dark:text-indigo-200">
                  {notes}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0D11]/70 p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  Compare with your photo below. Use <span className="font-semibold text-slate-900 dark:text-slate-100">+ Add Course</span> or <span className="font-semibold text-slate-900 dark:text-slate-100">+ Add Slot</span> if anything was missed.
                </span>
                {imagePreview && (
                  <button
                    type="button"
                    onClick={() => setShowPhotoInReview((v) => !v)}
                    className="inline-flex items-center gap-1.5 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline shrink-0"
                  >
                    {showPhotoInReview ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide Photo</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Show Photo</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {imagePreview && showPhotoInReview && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D11] p-2">
                  <img
                    src={imagePreview}
                    alt="Uploaded timetable reference"
                    className="max-h-56 w-full object-contain rounded-lg"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Semester Start Date
                  </span>
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Semester End Date
                  </span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </label>
                <div className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Mandatory Attendance %
                  </span>
                  <div className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#0B0D11] px-3 flex items-center justify-between text-xs font-mono font-bold tabular-nums text-slate-700 dark:text-slate-200">
                    <span>85%</span>
                    <span className="text-[11px] font-sans font-medium text-slate-500 dark:text-slate-400">
                      Locked
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Verify your actual semester start &amp; end dates so held classes match reality, and scan your Academic Calendar in Planner for holidays.
                </p>
              </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Detected Courses ({parsedCourses.length})
                  </h3>
                  <button
                    type="button"
                    onClick={addManualCourse}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline min-h-[36px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Course
                  </button>
                </div>
                <div className="space-y-2">
                  {parsedCourses.map((course, idx) => (
                    <div
                      key={course.tempId}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B0D11] space-y-2"
                    >
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={course.code}
                          placeholder="Code"
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            const oldCode = course.code;
                            setParsedCourses((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, code: val } : c
                              )
                            );
                            setParsedSlots((prev) =>
                              prev.map((s) =>
                                s.courseCode === oldCode
                                  ? { ...s, courseCode: val }
                                  : s
                              )
                            );
                          }}
                          className="col-span-3 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161D] px-2.5 text-xs font-mono font-semibold text-slate-900 dark:text-slate-100"
                        />
                        <input
                          type="text"
                          value={course.name}
                          placeholder="Course Name"
                          onChange={(e) =>
                            setParsedCourses((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, name: e.target.value } : c
                              )
                            )
                          }
                          className="col-span-5 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161D] px-2.5 text-xs text-slate-900 dark:text-slate-100"
                        />
                        <select
                          value={course.type}
                          onChange={(e) => {
                            const nextType = e.target.value as ClassType;
                            setParsedCourses((prev) =>
                              prev.map((c, i) =>
                                i === idx ? { ...c, type: nextType } : c
                              )
                            );
                            setParsedSlots((prev) =>
                              prev.map((s) =>
                                s.courseCode === course.code
                                  ? { ...s, type: nextType }
                                  : s
                              )
                            );
                          }}
                          className="col-span-3 min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#13161D] px-2 text-xs text-slate-900 dark:text-slate-100"
                        >
                          <option value="Lecture">Lecture</option>
                          <option value="Lab">Lab</option>
                          <option value="Tutorial">Tutorial</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => removeCourse(idx)}
                          aria-label="Remove course"
                          className="col-span-1 min-h-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      {course.groupOptions && course.groupOptions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[11px]">
                          <span className="text-slate-500 dark:text-slate-400">
                            Split-group lab · Assign your team or keep day name:
                          </span>
                          {course.defaultDayName && (
                            <button
                              type="button"
                              onClick={() => {
                                const oldCode = course.code;
                                const nextCode =
                                  course.defaultDayCode || oldCode;
                                setParsedCourses((prev) =>
                                  prev.map((c, i) =>
                                    i === idx
                                      ? {
                                          ...c,
                                          name: course.defaultDayName!,
                                          code: nextCode,
                                        }
                                      : c
                                  )
                                );
                                if (nextCode !== oldCode) {
                                  setParsedSlots((prev) =>
                                    prev.map((s) =>
                                      s.courseCode === oldCode
                                        ? { ...s, courseCode: nextCode }
                                        : s
                                    )
                                  );
                                }
                              }}
                              className={`px-2 py-1 rounded-md border font-medium transition-colors ${
                                course.name === course.defaultDayName
                                  ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              {course.defaultDayName}
                            </button>
                          )}
                          {course.groupOptions.map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => {
                                const oldCode = course.code;
                                const slug = opt
                                  .replace(/\blab\b/gi, '')
                                  .trim()
                                  .replace(/[^a-zA-Z0-9]+/g, '')
                                  .toUpperCase()
                                  .slice(0, 6);
                                const candidateCode = slug
                                  ? `${slug}-LAB`
                                  : oldCode;
                                const codeTaken = parsedCourses.some(
                                  (c, i) => i !== idx && c.code === candidateCode
                                );
                                const nextCode = codeTaken
                                  ? oldCode
                                  : candidateCode;
                                setParsedCourses((prev) =>
                                  prev.map((c, i) =>
                                    i === idx
                                      ? { ...c, name: opt, code: nextCode }
                                      : c
                                  )
                                );
                                if (nextCode !== oldCode) {
                                  setParsedSlots((prev) =>
                                    prev.map((s) =>
                                      s.courseCode === oldCode
                                        ? { ...s, courseCode: nextCode }
                                        : s
                                    )
                                  );
                                }
                              }}
                              className={`px-2 py-1 rounded-md border font-medium transition-colors ${
                                course.name === opt
                                  ? 'border-indigo-500 bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              {opt}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Weekly Slots ({parsedSlots.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => addManualSlot(1)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline min-h-[36px]"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Slot
                  </button>
                </div>
                <div className="space-y-3">
                  {[1, 2, 3, 4, 5, 6, 0]
                    .filter(
                      (dow) =>
                        dow !== 0 || parsedSlots.some((s) => s.dayOfWeek === 0)
                    )
                    .map((dow) => {
                      const dayItems = parsedSlots
                        .map((slot, idx) => ({ slot, idx }))
                        .filter(({ slot }) => slot.dayOfWeek === dow)
                        .sort((a, b) =>
                          a.slot.startTime.localeCompare(b.slot.startTime)
                        );
                      return (
                        <div
                          key={dow}
                          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0B0D11]/70 p-2.5 space-y-2"
                        >
                          <div className="flex items-center justify-between px-1">
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                              {DAY_FULL_NAMES[dow]}{' '}
                              <span className="font-mono font-normal text-slate-500 dark:text-slate-400">
                                ({dayItems.length})
                              </span>
                            </span>
                            <button
                              type="button"
                              onClick={() => addManualSlot(dow)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                            >
                              <Plus className="w-3 h-3" />
                              Add {DAY_NAMES[dow]}
                            </button>
                          </div>

                          {dayItems.length === 0 ? (
                            <p className="text-[11px] text-slate-400 dark:text-slate-500 px-1 py-1">
                              No classes on {DAY_FULL_NAMES[dow]}.
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {dayItems.map(({ slot, idx }) => (
                                <div
                                  key={idx}
                                  className="grid grid-cols-12 gap-1.5 items-center p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D]"
                                >
                                  <select
                                    value={slot.dayOfWeek}
                                    onChange={(e) =>
                                      setParsedSlots((prev) =>
                                        prev.map((s, i) =>
                                          i === idx
                                            ? {
                                                ...s,
                                                dayOfWeek: Number(
                                                  e.target.value
                                                ),
                                              }
                                            : s
                                        )
                                      )
                                    }
                                    className="col-span-2 min-h-[36px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-1.5 text-xs text-slate-900 dark:text-slate-100"
                                  >
                                    {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                                      <option key={d} value={d}>
                                        {DAY_NAMES[d]}
                                      </option>
                                    ))}
                                  </select>
                                  <select
                                    value={slot.courseCode}
                                    onChange={(e) => {
                                      const nextCode = e.target.value;
                                      const matched = parsedCourses.find(
                                        (c) => c.code === nextCode
                                      );
                                      setParsedSlots((prev) =>
                                        prev.map((s, i) =>
                                          i === idx
                                            ? {
                                                ...s,
                                                courseCode: nextCode,
                                                type: matched
                                                  ? matched.type
                                                  : s.type,
                                              }
                                            : s
                                        )
                                      );
                                    }}
                                    className="col-span-4 min-h-[36px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2 text-xs text-slate-900 dark:text-slate-100"
                                  >
                                    {parsedCourses.map((c) => (
                                      <option key={c.tempId} value={c.code}>
                                        {c.code} · {c.name}
                                      </option>
                                    ))}
                                  </select>
                                  <input
                                    type="time"
                                    value={slot.startTime}
                                    onChange={(e) =>
                                      setParsedSlots((prev) =>
                                        prev.map((s, i) =>
                                          i === idx
                                            ? { ...s, startTime: e.target.value }
                                            : s
                                        )
                                      )
                                    }
                                    className="col-span-2 min-h-[36px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                                  />
                                  <input
                                    type="time"
                                    value={slot.endTime}
                                    onChange={(e) =>
                                      setParsedSlots((prev) =>
                                        prev.map((s, i) =>
                                          i === idx
                                            ? { ...s, endTime: e.target.value }
                                            : s
                                        )
                                      )
                                    }
                                    className="col-span-2 min-h-[36px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-1.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                                  />
                                  <input
                                    type="text"
                                    value={slot.room || ''}
                                    placeholder="Room"
                                    onChange={(e) =>
                                      setParsedSlots((prev) =>
                                        prev.map((s, i) =>
                                          i === idx
                                            ? { ...s, room: e.target.value }
                                            : s
                                        )
                                      )
                                    }
                                    className="col-span-1 min-h-[36px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-1.5 text-xs text-slate-900 dark:text-slate-100"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => removeSlot(idx)}
                                    aria-label="Remove slot"
                                    className="col-span-1 min-h-[36px] flex items-center justify-center rounded-md text-slate-400 hover:text-rose-500"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                </div>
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
                    <span>Reading Timetable...</span>
                  </>
                ) : (
                  <span>Extract Courses & Slots</span>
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
                <span>Apply to Semester</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
