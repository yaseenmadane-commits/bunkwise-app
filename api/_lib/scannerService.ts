import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

export class ScannerHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ScannerHttpError(
      403,
      'GEMINI_API_KEY is not configured on the server. Add GEMINI_API_KEY in Environment Variables.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

let primaryQuotaCooldownUntil = 0;

async function generateWithFallback(params: {
  ai: GoogleGenAI;
  contents: { parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> };
  config: Record<string, unknown>;
}): Promise<string> {
  const { ai, contents, config } = params;
  const now = Date.now();
  const attempts: Array<{ model: string; thinkingLevel?: ThinkingLevel; maxTimeoutMs: number; delayBeforeMs: number }> = [
    { model: 'gemini-3.1-flash-lite', maxTimeoutMs: 16000, delayBeforeMs: 0 },
    { model: 'gemini-3.1-flash-lite', maxTimeoutMs: 14000, delayBeforeMs: 1200 },
    { model: 'gemini-3.1-flash-lite', maxTimeoutMs: 14000, delayBeforeMs: 2400 },
  ];

  if (now >= primaryQuotaCooldownUntil) {
    attempts.push({
      model: 'gemini-4-hydrogen',
      thinkingLevel: ThinkingLevel.LOW,
      maxTimeoutMs: 14000,
      delayBeforeMs: 1200,
    });
  }

  let lastErr: unknown = null;
  let sawQuotaExceeded = false;
  let skipModelOnQuota: string | null = null;
  const overallStart = Date.now();

  for (let i = 0; i < attempts.length; i++) {
    const { model, thinkingLevel, maxTimeoutMs, delayBeforeMs } = attempts[i];
    if (skipModelOnQuota && model === skipModelOnQuota) {
      continue;
    }
    if (i > 0 && delayBeforeMs > 0) {
      await new Promise((r) => setTimeout(r, delayBeforeMs));
    }
    const elapsed = Date.now() - overallStart;
    const remainingBudget = 44000 - elapsed;
    if (remainingBudget < 5000) {
      break;
    }
    const timeoutMs = Math.min(maxTimeoutMs, remainingBudget);

    try {
      const callPromise = ai.models.generateContent({
        model,
        contents,
        config: {
          ...config,
          ...(thinkingLevel ? { thinkingConfig: { thinkingLevel } } : {}),
        },
      });
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error(`Timeout after ${timeoutMs}ms`)), timeoutMs)
      );
      const response = await Promise.race([callPromise, timeoutPromise]);
      const text = response.text;
      if (text && text.trim()) {
        return text;
      }
      lastErr = new Error(`Empty response from ${model}.`);
    } catch (err: unknown) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[scanner] Attempt ${i + 1} (${model}) failed:`, msg.slice(0, 260));
      const isAuthErr =
        msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED');
      const isQuotaErr = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED');

      if (isQuotaErr) {
        sawQuotaExceeded = true;
        skipModelOnQuota = model;
        if (
          model === 'gemini-4-hydrogen' &&
          (msg.includes('PerDay') || msg.includes('GenerateRequestsPerDay') || msg.includes('limit: 20'))
        ) {
          primaryQuotaCooldownUntil = Date.now() + 15 * 60 * 1000;
        }
      }

      if (isAuthErr) {
        throw err;
      }
    }
  }

  const finalMsg = lastErr instanceof Error ? lastErr.message : String(lastErr || '');
  if (
    sawQuotaExceeded &&
    !finalMsg.includes('429') &&
    !finalMsg.includes('RESOURCE_EXHAUSTED')
  ) {
    throw new Error('RESOURCE_EXHAUSTED: Scanner rate or daily quota limit reached.');
  }
  throw lastErr || new Error('Empty response from scanner.');
}

function parseModelJsonObject<T>(rawText: string): T {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('Scanner returned malformed JSON. Please retry with a clearer photo.');
  }
}

export function mapScannerError(
  err: unknown,
  fallbackMessage: string
): { status: number; error: string } {
  if (err instanceof ScannerHttpError) {
    return { status: err.status, error: err.message };
  }

  const rawMessage = err instanceof Error ? err.message : fallbackMessage;
  let friendlyMessage = rawMessage;
  try {
    const parsedErr = JSON.parse(rawMessage);
    if (parsedErr?.error?.message) {
      friendlyMessage = parsedErr.error.message;
    }
  } catch {
    // keep rawMessage if not JSON
  }

  if (
    rawMessage.includes('API_KEY_INVALID') ||
    rawMessage.includes('PERMISSION_DENIED') ||
    rawMessage.includes('GEMINI_API_KEY is not configured')
  ) {
    return {
      status: 403,
      error:
        'Gemini API key is missing or invalid. Please check your GEMINI_API_KEY environment variable.',
    };
  }

  if (rawMessage.includes('RESOURCE_EXHAUSTED') || rawMessage.includes('429')) {
    return {
      status: 429,
      error:
        'Daily free AI scanner limit or rate limit reached. Please try again later, or add a billing-enabled API key.',
    };
  }

  if (
    rawMessage.includes('503') ||
    rawMessage.includes('UNAVAILABLE') ||
    rawMessage.includes('Timeout')
  ) {
    return {
      status: 503,
      error:
        'Gemini AI vision servers are experiencing temporary high demand (503). Please wait 5 seconds and tap Extract again.',
    };
  }

  return { status: 500, error: friendlyMessage };
}

export async function parseTimetableImage(body: {
  imageBase64?: string;
  mimeType?: string;
  hint?: string;
}) {
  const { imageBase64, mimeType, hint } = body || {};

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    throw new ScannerHttpError(400, 'Please upload a valid timetable image.');
  }

  const cleanedBase64 = imageBase64.includes(',')
    ? imageBase64.split(',')[1]
    : imageBase64;
  const resolvedMime =
    mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

  const ai = getGeminiClient();

  const prompt = [
    'You are an expert, ultra-strict academic timetable parser for engineering university schedules.',
    'Analyze this timetable photo/screenshot carefully, cell by cell, and extract ONLY the recurring class slots and unique courses that are clearly visible and legible in the image.',
    'CRITICAL STRICTNESS RULES:',
    '- NEVER invent, guess, extrapolate, or hallucinate any course, code, slot, room, or professor name. Every extracted item MUST be directly supported by visible text in this image.',
    '- NEVER copy a class into an empty/blank cell or "FREE" cell by guessing a pattern.',
    '- If the image is blank, solid-colored, too blurry to read, or does not contain a readable timetable, return empty arrays {"detectedLayout":"list","timeHeaders":[],"legendEntries":[],"courses":[],"slots":[]} and explain why in "notes".',
    'Step-by-step extraction process (follow strictly in order):',
    '1. Determine "detectedLayout" ("days_as_rows", "days_as_columns", or "list") and transcribe EVERY time column/row header in exact left-to-right (or top-to-bottom) order into "timeHeaders" (including Break/Lunch headers if in the header row).',
    '2. Read EVERY entry in any subject/staff legend table (usually below or beside the grid) into "legendEntries", mapping every subject code/abbreviation (e.g., OS, DSDCO, GT, CP, BCS301, 22CS31) to its exact printed full name (e.g. "GT & DMS", "Community Project"), type (Lecture/Lab/Tutorial), room, and instructor/staff name.',
    '3. If a default Class Room (e.g., "LH-4", "Room 302") or semester/effective date (e.g., "W.E.F: 07-09-2026" => "2026-09-07") is printed in the timetable header, extract defaultRoom, semesterStartDate, and semesterEndDate in YYYY-MM-DD.',
    '4. Walk EVERY weekday row/column cell by cell and align each visible class strictly with its exact header(s) from "timeHeaders":',
    '   - STAGGERED LUNCH / BREAKS: Different weekdays may have "Lunch" or "Break" in different columns (e.g. 12:25-1:15 on Wed/Thu/Fri vs 1:15-2:05 on Mon/Tue). NEVER shift or drop cells—always align every cell to the exact column header directly above it!',
    '   - dayOfWeek MUST be an integer: 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday, 0=Sunday.',
    '   - startTime and endTime MUST be 24-hour HH:MM strings (e.g., "09:00", "14:00"). Convert afternoon 12h times like 1:00–6:59 into 13:00–18:59 (keep 7:30–8:30 AM as 07:30–08:30, and 12:00–12:59 as 12:00–12:59).',
    '   - MERGED CELLS & LABS: Count how many period columns/rows a cell box spans ("colSpan", e.g. 1 for a normal lecture, 2 or 3 for a merged lab). Look carefully at BOTH the left and right (or top and bottom) borders of every Lab box relative to "timeHeaders"—a Lab block almost always spans 2 or 3 periods (e.g., 11:35-12:25 AND 12:25-1:15 => colSpan=2, startTime="11:35", endTime="13:15", NEVER stop at 12:25 if the box spans both columns!).',
    '   - Every slot.courseCode MUST exactly match one of courses[].code.',
    '   - Tutorial suffixes like "(T)" or "Tut" for an existing theory course should keep the theory courseCode (unless listed as a separate subject in the legend) with slot.type="Tutorial".',
    '   - NEVER invent placeholder strings like "Not specified", "N/A", or "Unknown" for room or instructor—leave them empty/omitted if not printed.',
    '   - NEVER output Lunch, Tea/Short Break, Recess, Free Period, "-", or empty cells as courses or slots.',
    '   - COMPLETENESS CHECK: You MUST extract EVERY SINGLE visible weekday row (Monday through Friday/Saturday) completely into "slots". NEVER truncate or stop after Monday/Tuesday—every course in "courses" must have all of its weekly slots included.',
    '5. SPLIT-GROUP / ROTATING LABS (IMPORTANT): If a lab cell lists multiple slash-separated or batch-divided labs (e.g., "OOP/Digital/DSA Lab", "OOP/DSDCO/DSA Lab", "B1: OOP / B2: DSA"), because the class is divided into teams and each team attends one lab on that day:',
    '   - NEVER output 3 separate parallel slots/courses for the same day and time block.',
    '   - Instead, create ONE Lab course per weekday that this lab block occurs, named after the day it is on: "Monday Lab", "Tuesday Lab", "Wednesday Lab", "Thursday Lab", "Friday Lab", or "Saturday Lab", with code "MON-LAB", "TUE-LAB", "WED-LAB", "THU-LAB", "FRI-LAB", or "SAT-LAB" (use MON-LAB-2 etc. only if two separate lab blocks exist on the same day).',
    '   - Populate "groupOptions" on each day-named lab course with the clean individual lab choices visible in that cell (e.g., ["OOP Lab", "Digital Lab", "DSA Lab"]).',
    hint ? `Student hint/context: ${hint}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const baseSchema = {
    type: Type.OBJECT,
    properties: {
      detectedLayout: {
        type: Type.STRING,
        description: 'One of: days_as_rows, days_as_columns, list',
      },
      defaultRoom: {
        type: Type.STRING,
        description: 'Optional default classroom printed in the timetable header, e.g. LH-4',
      },
      timeHeaders: {
        type: Type.ARRAY,
        description: 'Ordered list of time slot headers read directly from the timetable grid, e.g. ["09:00-10:00", "10:00-11:00", "11:00-11:15 Break"]',
        items: { type: Type.STRING },
      },
      legendEntries: {
        type: Type.ARRAY,
        description: 'Subject code-to-name mappings read from the timetable legend/footer table if present.',
        items: {
          type: Type.OBJECT,
          properties: {
            shortCode: { type: Type.STRING },
            fullName: { type: Type.STRING },
            type: { type: Type.STRING },
            room: { type: Type.STRING },
            instructor: { type: Type.STRING },
          },
          required: ['shortCode', 'fullName'],
        },
      },
      semesterStartDate: {
        type: Type.STRING,
        description: 'Optional YYYY-MM-DD semester start/effective date if printed on the timetable.',
      },
      semesterEndDate: {
        type: Type.STRING,
        description: 'Optional YYYY-MM-DD semester end date if printed on the timetable.',
      },
      courses: {
        type: Type.ARRAY,
        description: 'Unique courses extracted from the timetable.',
        items: {
          type: Type.OBJECT,
          properties: {
            code: { type: Type.STRING, description: 'Short course code e.g. CS301 or MON-LAB' },
            name: { type: Type.STRING, description: 'Full course name e.g. Operating Systems or Monday Lab' },
            type: {
              type: Type.STRING,
              description: 'Must be one of: Lecture, Lab, Tutorial',
            },
            room: { type: Type.STRING, description: 'Default room or lab number if visible' },
            instructor: { type: Type.STRING, description: 'Instructor initials or name if visible' },
            groupOptions: {
              type: Type.ARRAY,
              description: 'Optional list of individual lab options if the cell contained split-group labs like OOP/DSDCO/DSA Lab.',
              items: { type: Type.STRING },
            },
          },
          required: ['code', 'name', 'type'],
        },
      },
      slots: {
        type: Type.ARRAY,
        description: 'Weekly recurring class slots, strictly aligned to timeHeaders.',
        items: {
          type: Type.OBJECT,
          properties: {
            courseCode: { type: Type.STRING, description: 'Exact matching course code from courses list' },
            dayOfWeek: {
              type: Type.INTEGER,
              description: '0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat',
            },
            colSpan: {
              type: Type.INTEGER,
              description: 'Number of period columns/rows spanned by this cell box (1 for single period, 2 or 3 for merged lab blocks).',
            },
            startTime: { type: Type.STRING, description: '24h HH:MM start time from the first spanned timeHeader' },
            endTime: { type: Type.STRING, description: '24h HH:MM end time from the last spanned timeHeader' },
            room: { type: Type.STRING, description: 'Room if shown in cell' },
            type: { type: Type.STRING, description: 'Lecture, Lab, or Tutorial' },
          },
          required: ['courseCode', 'dayOfWeek', 'colSpan', 'startTime', 'endTime', 'type'],
        },
      },
      notes: {
        type: Type.STRING,
        description: 'Short note about any ambiguities, split-group labs, or Saturday schedules detected.',
      },
    },
    required: ['detectedLayout', 'timeHeaders', 'courses', 'slots'],
  };

  const requestContents = {
    parts: [
      {
        inlineData: {
          mimeType: resolvedMime,
          data: cleanedBase64,
        },
      },
      { text: prompt },
    ],
  };

  const responseText = await generateWithFallback({
    ai,
    contents: requestContents,
    config: {
      maxOutputTokens: 8192,
      systemInstruction:
        'Extract university timetable data with 100% precision strictly from the provided image. First transcribe timeHeaders and legendEntries in exact order so merged cells, breaks, and subject names stay completely aligned. Extract EVERY weekday row completely (Mon through Fri/Sat). Never guess or fill empty cells. For split-group labs like OOP/DSDCO/DSA Lab, name each day\'s lab course after its weekday (e.g. Monday Lab, Wednesday Lab) instead of duplicating 3 labs on the same day. If no timetable text is legible in the image, return empty courses and slots arrays—never fabricate sample data.',
      responseMimeType: 'application/json',
      responseSchema: baseSchema,
    },
  });

  const parsed = parseModelJsonObject<{
    detectedLayout?: string;
    defaultRoom?: string;
    timeHeaders?: string[];
    legendEntries?: Array<{
      shortCode?: string;
      fullName?: string;
      type?: string;
      room?: string;
      instructor?: string;
    }>;
    semesterStartDate?: string;
    semesterEndDate?: string;
    courses?: Array<{
      code: string;
      name: string;
      type: string;
      room?: string;
      instructor?: string;
      groupOptions?: string[];
    }>;
    slots?: Array<{
      courseCode: string;
      dayOfWeek: number | string;
      colSpan?: number;
      startTime: string;
      endTime: string;
      room?: string;
      type: string;
    }>;
    notes?: string;
  }>(responseText);

  const parseTimeParts = (raw: string): { hh: number; mm: number; mer?: string } | null => {
    const s = String(raw || '').trim().toUpperCase();
    const m = s.match(/(\d{1,2})[:.](\d{2})\s*(AM|PM)?/);
    if (!m) return null;
    return {
      hh: Number(m[1]),
      mm: Number(m[2]),
      mer: m[3],
    };
  };

  const normalizeTimePair24 = (
    rawStart: string,
    rawEnd: string
  ): { startTime: string; endTime: string } => {
    const sp = parseTimeParts(rawStart) || { hh: 9, mm: 0 };
    const ep = parseTimeParts(rawEnd) || { hh: (sp.hh + 1) % 24, mm: sp.mm };

    const to24 = (p: { hh: number; mm: number; mer?: string }, forceMorningSeven: boolean) => {
      let hh = p.hh;
      if (p.mer === 'PM' && hh < 12) hh += 12;
      else if (p.mer === 'AM' && hh === 12) hh = 0;
      else if (!p.mer) {
        if (hh >= 1 && hh <= 6) hh += 12;
        else if (hh === 7 && !forceMorningSeven) hh += 12;
      }
      return {
        hh: Math.min(23, Math.max(0, hh)),
        mm: Math.min(59, Math.max(0, p.mm)),
      };
    };

    const isMorningSeven = !sp.mer && sp.hh === 7 && (ep.hh === 8 || ep.hh === 9);
    const start = to24(sp, isMorningSeven);
    const end = to24(ep, false);

    if (
      !ep.mer &&
      end.hh * 60 + end.mm <= start.hh * 60 + start.mm &&
      end.hh < 12
    ) {
      end.hh = Math.min(23, end.hh + 12);
    }

    const fmt = (h: number, m: number) =>
      `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    return {
      startTime: fmt(start.hh, start.mm),
      endTime: fmt(end.hh, end.mm),
    };
  };

  const normalizeDow = (raw: number | string): number => {
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      return Math.max(0, Math.min(6, Math.round(raw)));
    }
    const s = String(raw || '').trim().toLowerCase();
    if (s.startsWith('sun')) return 0;
    if (s.startsWith('mon')) return 1;
    if (s.startsWith('tue')) return 2;
    if (s.startsWith('wed')) return 3;
    if (s.startsWith('thu')) return 4;
    if (s.startsWith('fri')) return 5;
    if (s.startsWith('sat')) return 6;
    const n = Number(s);
    return Number.isFinite(n) ? Math.max(0, Math.min(6, n)) : 1;
  };

  const compact = (val: string) =>
    String(val || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');

  const isBreakNoise = (val: string) =>
    /^\s*(lunch|lunch\s*break|tea\s*break|short\s*break|break|recess|free|free\s*period|no\s*class|nil|n\/a|-+|--+)\s*$/i.test(
      String(val || '').trim()
    );

  const parsedPeriodHeaders = Array.isArray(parsed.timeHeaders)
    ? parsed.timeHeaders
        .filter((h) => !/(break|lunch|recess)/i.test(String(h || '')))
        .map((h) => {
          const matches = String(h || '').match(
            /(\d{1,2}[:.]\d{2}\s*(?:AM|PM)?)/gi
          );
          if (!matches || matches.length < 2) return null;
          return normalizeTimePair24(matches[0], matches[1]);
        })
        .filter((x): x is { startTime: string; endTime: string } => x !== null)
    : [];

  const legendList = Array.isArray(parsed.legendEntries)
    ? parsed.legendEntries
    : [];

  const cleanOptionalMeta = (val?: string): string | undefined => {
    const s = String(val || '').trim();
    if (
      !s ||
      /^(not\s*specified|n\/?a|none|unknown|null|undefined|-+)$/i.test(s)
    ) {
      return undefined;
    }
    return s;
  };

  const headerDefaultRoom = cleanOptionalMeta(parsed.defaultRoom);

  const initialsOf = (label: string) =>
    String(label || '')
      .split(/[\s&/-]+/)
      .filter((w) => w.length > 0 && !/^(and|of|for|in|to|the)$/i.test(w))
      .map((w) => w[0].toUpperCase())
      .join('');

  const findLegendMatch = (code: string, name: string) => {
    const upperCode = code.toUpperCase();
    const compactCode = compact(upperCode);
    const upperName = name.toUpperCase();
    return legendList.find((le) => {
      const sc = String(le.shortCode || '').trim().toUpperCase();
      const fn = String(le.fullName || '').trim().toUpperCase();
      if (!sc && !fn) return false;
      if (sc && (sc === upperCode || compact(sc) === compactCode)) return true;
      if (sc && sc.split(/[\s&/,-]+/).includes(upperCode)) return true;
      if (fn && (initialsOf(fn) === compactCode || (sc && initialsOf(sc) === compactCode))) {
        return true;
      }
      if (fn && compact(fn) === compact(upperName) && compact(upperName).length >= 3) {
        return true;
      }
      return false;
    });
  };

  if (Array.isArray(parsed.courses)) {
    parsed.courses = parsed.courses
      .filter((c) => !isBreakNoise(c.name) && !isBreakNoise(c.code))
      .map((c) => {
        const code = String(c.code || 'COURSE').trim().toUpperCase();
        let name = String(c.name || c.code || 'Untitled Course').trim();
        const courseType =
          c.type === 'Lab' || c.type === 'Tutorial' ? c.type : 'Lecture';
        let room = cleanOptionalMeta(c.room);
        let instructor = cleanOptionalMeta(c.instructor);

        const legendMatch = findLegendMatch(code, name);
        if (legendMatch) {
          const candidateName =
            legendMatch.fullName && legendMatch.fullName.trim().length > 0
              ? legendMatch.fullName.trim()
              : legendMatch.shortCode?.trim();
          if (
            candidateName &&
            (compact(name) === compact(code) ||
              candidateName.length > name.length)
          ) {
            name = candidateName;
          }
          if (!room) room = cleanOptionalMeta(legendMatch.room);
          if (!instructor) {
            instructor = cleanOptionalMeta(legendMatch.instructor);
          }
        }

        if (!room && courseType !== 'Lab' && headerDefaultRoom) {
          room = headerDefaultRoom;
        }

        const cleanedGroupOptions = Array.isArray(c.groupOptions)
          ? c.groupOptions
              .flatMap((opt) =>
                String(opt || '')
                  .split(/\s*[/,|]\s*/)
                  .map((p) => p.trim())
              )
              .filter(Boolean)
              .map((p) => (/\blab\b/i.test(p) ? p : `${p} Lab`))
          : undefined;

        return {
          ...c,
          code,
          name,
          room,
          instructor,
          groupOptions:
            cleanedGroupOptions && cleanedGroupOptions.length > 0
              ? Array.from(new Set(cleanedGroupOptions))
              : undefined,
          type: courseType,
        };
      });
  }

  if (Array.isArray(parsed.slots)) {
    const coursesList = Array.isArray(parsed.courses) ? parsed.courses : [];
    parsed.slots = parsed.slots
      .filter((s) => !isBreakNoise(s.courseCode))
      .map((s) => {
        const times = normalizeTimePair24(s.startTime, s.endTime);
        let finalEnd = times.endTime;

        const span = Number(s.colSpan || 1);
        if (span >= 2 && parsedPeriodHeaders.length > 0) {
          const startIdx = parsedPeriodHeaders.findIndex(
            (h) => h.startTime === times.startTime
          );
          if (
            startIdx >= 0 &&
            startIdx + span - 1 < parsedPeriodHeaders.length
          ) {
            const expectedEnd =
              parsedPeriodHeaders[startIdx + span - 1].endTime;
            const firstColEnd = parsedPeriodHeaders[startIdx].endTime;
            if (finalEnd === firstColEnd && expectedEnd > times.startTime) {
              finalEnd = expectedEnd;
            }
          }
        }

        const rawCode = String(s.courseCode || '').trim().toUpperCase();
        const compactRaw = compact(rawCode);
        const matched = coursesList.find((c) => {
          const cCode = c.code.toUpperCase();
          const cName = c.name.toUpperCase();
          return (
            cCode === rawCode ||
            compact(cCode) === compactRaw ||
            cName === rawCode ||
            compact(cName) === compactRaw ||
            cName.includes(`(${rawCode})`)
          );
        });
        const rawType = String(s.type || '').toLowerCase();
        const normType =
          rawType.includes('lab') || rawType.includes('prac')
            ? 'Lab'
            : rawType.includes('tut')
              ? 'Tutorial'
              : matched?.type || 'Lecture';
        const slotRoom =
          cleanOptionalMeta(s.room) ||
          matched?.room ||
          (normType !== 'Lab' ? headerDefaultRoom : undefined);
        return {
          ...s,
          room: slotRoom,
          type: normType,
          courseCode: matched ? matched.code : rawCode,
          dayOfWeek: normalizeDow(s.dayOfWeek),
          startTime: times.startTime,
          endTime: finalEnd,
        };
      })
      .filter((s) => s.endTime > s.startTime);
  }

  const dayFull = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const dayShort = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  if (Array.isArray(parsed.courses) && Array.isArray(parsed.slots)) {
    const nextCourses: typeof parsed.courses = [];
    const nextSlots = [...parsed.slots];
    const usedCodes = new Set(
      parsed.courses.map((c) => String(c.code || '').toUpperCase())
    );

    for (const course of parsed.courses) {
      const nameStr = String(course.name || '');
      const isLab = course.type === 'Lab' || /\blab\b/i.test(nameStr);
      const slashParts = nameStr
        .split('/')
        .map((p) => p.replace(/\blab\b/gi, '').trim())
        .filter(Boolean);

      if (isLab && slashParts.length >= 2) {
        const oldCode = String(course.code || '').toUpperCase();
        const matchingIndices = nextSlots
          .map((s, idx) => ({ s, idx }))
          .filter(({ s }) => String(s.courseCode || '').toUpperCase() === oldCode);

        if (matchingIndices.length > 0) {
          usedCodes.delete(oldCode);
          const options = slashParts.map((p) =>
            /\blab\b/i.test(p) ? p : `${p} Lab`
          );
          const codeByDow = new Map<number, string>();

          for (const { s, idx } of matchingIndices) {
            const dow = normalizeDow(s.dayOfWeek);
            let dayCode = codeByDow.get(dow);
            if (!dayCode) {
              let candidate = `${dayShort[dow]}-LAB`;
              let suffix = 2;
              while (usedCodes.has(candidate)) {
                candidate = `${dayShort[dow]}-LAB-${suffix++}`;
              }
              usedCodes.add(candidate);
              dayCode = candidate;
              codeByDow.set(dow, dayCode);
              nextCourses.push({
                code: dayCode,
                name: `${dayFull[dow]} Lab`,
                type: 'Lab',
                room: course.room,
                instructor: course.instructor,
                groupOptions:
                  course.groupOptions && course.groupOptions.length > 0
                    ? course.groupOptions
                    : options,
              });
            }
            nextSlots[idx] = { ...s, courseCode: dayCode, type: 'Lab' };
          }
          continue;
        }
      }
      nextCourses.push(course);
    }

    const labSlotsByTimeKey = new Map<string, number[]>();
    const courseMapByCode = new Map(
      nextCourses.map((c) => [String(c.code || '').toUpperCase(), c])
    );
    nextSlots.forEach((s, idx) => {
      const c = courseMapByCode.get(String(s.courseCode || '').toUpperCase());
      if (s.type === 'Lab' || c?.type === 'Lab') {
        const key = `${normalizeDow(s.dayOfWeek)}_${s.startTime}`;
        const arr = labSlotsByTimeKey.get(key) || [];
        arr.push(idx);
        labSlotsByTimeKey.set(key, arr);
      }
    });

    const dropIndices = new Set<number>();
    for (const indices of labSlotsByTimeKey.values()) {
      if (indices.length <= 1) continue;
      const firstSlot = nextSlots[indices[0]];
      const dow = normalizeDow(firstSlot.dayOfWeek);
      const options = Array.from(
        new Set(
          indices.map((i) => {
            const code = String(nextSlots[i].courseCode || '').toUpperCase();
            const c = courseMapByCode.get(code);
            return c?.name || code;
          })
        )
      );
      let dayCode = `${dayShort[dow]}-LAB`;
      let suffix = 2;
      while (usedCodes.has(dayCode)) {
        dayCode = `${dayShort[dow]}-LAB-${suffix++}`;
      }
      usedCodes.add(dayCode);
      const mergedCourse = {
        code: dayCode,
        name: `${dayFull[dow]} Lab`,
        type: 'Lab',
        room: firstSlot.room,
        groupOptions: options,
      };
      nextCourses.push(mergedCourse);
      courseMapByCode.set(dayCode, mergedCourse);
      nextSlots[indices[0]] = { ...firstSlot, courseCode: dayCode, type: 'Lab' };
      for (let k = 1; k < indices.length; k++) {
        dropIndices.add(indices[k]);
      }
    }

    const dedupedSlots: typeof nextSlots = [];
    const seenSlotKeys = new Set<string>();
    nextSlots.forEach((slot, i) => {
      if (dropIndices.has(i)) return;
      const key = `${slot.courseCode.toUpperCase()}_${slot.dayOfWeek}_${slot.startTime}_${slot.endTime}`;
      if (seenSlotKeys.has(key)) return;
      seenSlotKeys.add(key);
      dedupedSlots.push(slot);
    });

    dedupedSlots.sort(
      (a, b) =>
        normalizeDow(a.dayOfWeek) - normalizeDow(b.dayOfWeek) ||
        a.startTime.localeCompare(b.startTime)
    );
    const mergedSlots: typeof nextSlots = [];
    for (const slot of dedupedSlots) {
      const prev = mergedSlots[mergedSlots.length - 1];
      const isLabSlot =
        slot.type === 'Lab' ||
        courseMapByCode.get(slot.courseCode.toUpperCase())?.type === 'Lab';
      if (
        prev &&
        isLabSlot &&
        prev.type === 'Lab' &&
        prev.dayOfWeek === slot.dayOfWeek &&
        prev.courseCode.toUpperCase() === slot.courseCode.toUpperCase() &&
        prev.endTime === slot.startTime
      ) {
        prev.endTime = slot.endTime;
      } else {
        mergedSlots.push(slot);
      }
    }

    const referencedCodes = new Set(
      mergedSlots.map((s) => String(s.courseCode || '').toUpperCase())
    );
    parsed.courses = nextCourses.filter(
      (c) =>
        referencedCodes.has(String(c.code || '').toUpperCase()) ||
        !c.groupOptions
    );
    parsed.slots = mergedSlots;
  }

  return parsed;
}

export async function parseAcademicCalendarImage(body: {
  imageBase64?: string;
  mimeType?: string;
  hint?: string;
}) {
  const { imageBase64, mimeType, hint } = body || {};

  if (!imageBase64 || typeof imageBase64 !== 'string') {
    throw new ScannerHttpError(400, 'Please upload a valid academic calendar image.');
  }

  const cleanedBase64 = imageBase64.includes(',')
    ? imageBase64.split(',')[1]
    : imageBase64;
  const resolvedMime =
    mimeType && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

  const ai = getGeminiClient();

  const prompt = [
    'You are an expert academic calendar parser for engineering university schedules.',
    'Analyze this semester/academic calendar photo or screenshot and extract ONLY dates, holidays, exam periods, fests, and extra working days that are visibly printed in the image.',
    'CRITICAL: If the image is blank, unreadable, or does not contain an academic calendar, return empty arrays {"holidays": [], "specialWorkingDays": []} and explain in "notes". NEVER invent dates.',
    'Rules:',
    '- Dates MUST be YYYY-MM-DD strings.',
    '- Extract semesterName, startDate (commencement of classes), and endDate (last instructional day / end of semester) if visible.',
    '- For "holidays": include public holidays, vacations, mid-semester/end-semester exam periods (where regular classes do not run), and college fests. Set kind to "holiday", "exam", or "fest".',
    '- For "specialWorkingDays": include working Saturdays or extra instructional days where classes run (especially if it says e.g. "Follows Monday timetable" or "Day order 1"). Set followsDayOfWeek as integer: 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat (default to 1=Mon if unspecified).',
    hint ? `Student hint/context: ${hint}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const requestConfig = {
    maxOutputTokens: 8192,
    systemInstruction:
      'Extract academic calendar dates, holidays, exam breaks, and extra working days into structured JSON strictly from the provided image.',
    responseMimeType: 'application/json',
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        semesterName: {
          type: Type.STRING,
          description: 'Semester or term title if visible, e.g. Odd Sem 2026',
        },
        startDate: {
          type: Type.STRING,
          description: 'Semester classes start date in YYYY-MM-DD if visible',
        },
        endDate: {
          type: Type.STRING,
          description: 'Semester classes end date in YYYY-MM-DD if visible',
        },
        holidays: {
          type: Type.ARRAY,
          description: 'Holidays, exam weeks, and fests where regular classes are off.',
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              startDate: { type: Type.STRING },
              endDate: { type: Type.STRING },
              kind: {
                type: Type.STRING,
                description: 'Must be one of: holiday, exam, fest',
              },
            },
            required: ['title', 'startDate', 'endDate', 'kind'],
          },
        },
        specialWorkingDays: {
          type: Type.ARRAY,
          description: 'Extra working days or working Saturdays/day-order swaps.',
          items: {
            type: Type.OBJECT,
            properties: {
              date: { type: Type.STRING },
              title: { type: Type.STRING },
              followsDayOfWeek: {
                type: Type.INTEGER,
                description: '0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat',
              },
            },
            required: ['date', 'title', 'followsDayOfWeek'],
          },
        },
        notes: {
          type: Type.STRING,
          description: 'Short note about extracted items or ambiguities.',
        },
      },
      required: ['holidays', 'specialWorkingDays'],
    },
  };

  const requestContents = {
    parts: [
      {
        inlineData: {
          mimeType: resolvedMime,
          data: cleanedBase64,
        },
      },
      { text: prompt },
    ],
  };

  const responseText = await generateWithFallback({
    ai,
    contents: requestContents,
    config: requestConfig,
  });

  const parsed = parseModelJsonObject<{
    semesterName?: string;
    startDate?: string;
    endDate?: string;
    holidays?: Array<{ title?: string; startDate?: string; endDate?: string; kind?: string }>;
    specialWorkingDays?: Array<{ date?: string; title?: string; followsDayOfWeek?: number | string }>;
    notes?: string;
  }>(responseText);

  const normIsoDate = (raw?: string): string | undefined => {
    const s = String(raw || '').trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const dmy = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (dmy) {
      return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
    }
    return undefined;
  };

  const startNorm = normIsoDate(parsed.startDate);
  const endNorm = normIsoDate(parsed.endDate);
  if (startNorm) parsed.startDate = startNorm;
  else delete parsed.startDate;
  if (endNorm) parsed.endDate = endNorm;
  else delete parsed.endDate;

  if (Array.isArray(parsed.holidays)) {
    parsed.holidays = parsed.holidays
      .map((h) => {
        const sd = normIsoDate(h.startDate);
        const ed = normIsoDate(h.endDate) || sd;
        if (!sd || !ed) return null;
        const kind =
          h.kind === 'exam' || h.kind === 'fest' ? h.kind : 'holiday';
        return {
          title: String(h.title || 'Holiday').trim(),
          startDate: sd,
          endDate: ed >= sd ? ed : sd,
          kind,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }

  if (Array.isArray(parsed.specialWorkingDays)) {
    parsed.specialWorkingDays = parsed.specialWorkingDays
      .map((sp) => {
        const d = normIsoDate(sp.date);
        if (!d) return null;
        const dow = Number(sp.followsDayOfWeek);
        return {
          date: d,
          title: String(sp.title || 'Extra Working Day').trim(),
          followsDayOfWeek: Number.isFinite(dow)
            ? Math.max(0, Math.min(6, Math.round(dow)))
            : 1,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }

  return parsed;
}
