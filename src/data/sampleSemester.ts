import { AppState, MonetizeConfig } from '../types/attendance';

function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(date: Date, days: number): Date {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

export function getTodayStr(): string {
  return formatLocalDate(new Date());
}

export const COURSE_PALETTE = [
  '#6366F1', // Indigo
  '#10B981', // Emerald
  '#F59E0B', // Amber
  '#0EA5E9', // Sky Blue
  '#06B6D4', // Cyan
  '#8B5CF6', // Violet
  '#F97316', // Orange
  '#14B8A6', // Teal
];

export const MANDATORY_ATTENDANCE_PERCENTAGE = 85;

export const DEFAULT_MONETIZE_CONFIG: MonetizeConfig = {
  showSponsoredBanner: true,
  sponsorTitle: 'Ace Semester Exams with AI Flashcards & Past Papers',
  sponsorCta: 'Try Free',
  sponsorUrl: 'https://notebooklm.google.com',
  sponsorTag: 'SPONSORED',
  affiliateEnabled: true,
  upiHandle: '',
  proPdfWatermark: false,
  adMode: 'sponsor',
  adsenseClientId: '',
  adsenseSlotId: '',
};

export function createEmptyState(): AppState {
  const today = new Date();
  const end = addDays(today, 120);
  return {
    config: {
      name: 'Sem 5 · B.Tech CSE',
      startDate: formatLocalDate(today),
      endDate: formatLocalDate(end),
      targetPercentage: MANDATORY_ATTENDANCE_PERCENTAGE,
      workingDays: [1, 2, 3, 4, 5],
    },
    courses: [],
    slots: [],
    overrides: [],
    extraClasses: [],
    holidays: [],
    specialWorkingDays: [],
    isDemo: false,
    monetize: { ...DEFAULT_MONETIZE_CONFIG },
  };
}

/**
 * Generates realistic CSE Sem 5 (Demo) matching the BunkWise dashboard:
 * - CS301 Database Systems (96%, 25/26, 1 bunked, 11 remaining)
 * - CS302 Operating Systems (62%, 16/26, 10 bunked, 12 remaining)
 * - CS303 Computer Networks (100%, 26/26, 0 bunked, 12 remaining)
 * - CS304 Design & Analysis of Algos (77%, 20/26, 6 bunked, 12 remaining)
 * - CS305 Artificial Intelligence (100%, 25/25, 0 bunked, 12 remaining)
 * - CS311 Systems & DBMS Lab (100%, 34/34, 0 bunked, 15 remaining)
 */
export function createSampleEngineeringState(): AppState {
  const today = new Date();
  const todayStr = formatLocalDate(today);
  const yesterdayStr = formatLocalDate(addDays(today, -1));
  const startStr = formatLocalDate(addDays(today, -65));
  const endStr = formatLocalDate(addDays(today, 30));

  const todayDow = today.getDay();
  // Ensure today has the 3 scheduled classes shown on the command dashboard (CS303, CS305, CS301)
  // even if tested on a weekend, while keeping Mon–Fri regular schedule
  const todayTargetDow = todayDow === 0 ? 1 : todayDow;

  const courses = [
    {
      id: 'c-cs301',
      code: 'CS301',
      name: 'Database Systems',
      type: 'Lecture' as const,
      color: '#10B981',
      room: 'LH-201',
      instructor: 'Prof. Mehta',
      weightPerClass: 1,
      baseline: { attended: 24, held: 25, asOfDate: yesterdayStr },
    },
    {
      id: 'c-cs302',
      code: 'CS302',
      name: 'Operating Systems',
      type: 'Lecture' as const,
      color: '#EF4444',
      room: 'LH-204',
      instructor: 'Dr. Nair',
      weightPerClass: 1,
      baseline: { attended: 16, held: 26, asOfDate: yesterdayStr },
    },
    {
      id: 'c-cs303',
      code: 'CS303',
      name: 'Computer Networks',
      type: 'Lecture' as const,
      color: '#10B981',
      room: 'LH-202',
      instructor: 'Dr. Kulkarni',
      weightPerClass: 1,
      baseline: { attended: 25, held: 25, asOfDate: yesterdayStr },
    },
    {
      id: 'c-cs304',
      code: 'CS304',
      name: 'Design & Analysis of Algos',
      type: 'Lecture' as const,
      color: '#EF4444',
      room: 'LH-301',
      instructor: 'Dr. Rao',
      weightPerClass: 1,
      baseline: { attended: 20, held: 26, asOfDate: yesterdayStr },
    },
    {
      id: 'c-cs305',
      code: 'CS305',
      name: 'Artificial Intelligence',
      type: 'Lecture' as const,
      color: '#10B981',
      room: 'LH-202',
      instructor: 'Prof. Sharma',
      weightPerClass: 1,
      baseline: { attended: 24, held: 24, asOfDate: yesterdayStr },
    },
    {
      id: 'c-cs311',
      code: 'CS311',
      name: 'Systems & DBMS Lab',
      type: 'Lab' as const,
      color: '#10B981',
      room: 'Lab-03',
      instructor: 'Dr. Nair & Prof. Mehta',
      weightPerClass: 2,
      baseline: { attended: 34, held: 34, asOfDate: yesterdayStr },
    },
  ];

  // Build weekly slots across Mon–Fri (+ todayTargetDow if Saturday) so remaining counts match ~11–15
  const slots = [
    // Today's active weekday (CS303, CS305, CS301)
    { id: 's-today-1', courseId: 'c-cs303', dayOfWeek: todayTargetDow, startTime: '09:00', endTime: '10:00', room: 'LH-202', type: 'Lecture' as const },
    { id: 's-today-2', courseId: 'c-cs305', dayOfWeek: todayTargetDow, startTime: '10:00', endTime: '11:00', room: 'LH-202', type: 'Lecture' as const },
    { id: 's-today-3', courseId: 'c-cs301', dayOfWeek: todayTargetDow, startTime: '11:15', endTime: '12:15', room: 'LH-201', type: 'Lecture' as const },

    // Other weekdays
    ...([1, 2, 3, 4, 5].filter((d) => d !== todayTargetDow).flatMap((d, idx) => {
      if (idx === 0) {
        return [
          { id: `s-w-${d}-1`, courseId: 'c-cs302', dayOfWeek: d, startTime: '09:00', endTime: '10:00', room: 'LH-204', type: 'Lecture' as const },
          { id: `s-w-${d}-2`, courseId: 'c-cs304', dayOfWeek: d, startTime: '10:00', endTime: '11:00', room: 'LH-301', type: 'Lecture' as const },
          { id: `s-w-${d}-3`, courseId: 'c-cs311', dayOfWeek: d, startTime: '14:00', endTime: '16:00', room: 'Lab-03', type: 'Lab' as const },
        ];
      }
      if (idx === 1) {
        return [
          { id: `s-w-${d}-1`, courseId: 'c-cs301', dayOfWeek: d, startTime: '09:00', endTime: '10:00', room: 'LH-201', type: 'Lecture' as const },
          { id: `s-w-${d}-2`, courseId: 'c-cs303', dayOfWeek: d, startTime: '10:00', endTime: '11:00', room: 'LH-202', type: 'Lecture' as const },
          { id: `s-w-${d}-3`, courseId: 'c-cs305', dayOfWeek: d, startTime: '11:15', endTime: '12:15', room: 'LH-202', type: 'Lecture' as const },
          { id: `s-w-${d}-4`, courseId: 'c-cs311', dayOfWeek: d, startTime: '14:00', endTime: '16:00', room: 'Lab-03', type: 'Lab' as const },
        ];
      }
      if (idx === 2) {
        return [
          { id: `s-w-${d}-1`, courseId: 'c-cs302', dayOfWeek: d, startTime: '09:00', endTime: '10:00', room: 'LH-204', type: 'Lecture' as const },
          { id: `s-w-${d}-2`, courseId: 'c-cs304', dayOfWeek: d, startTime: '10:00', endTime: '11:00', room: 'LH-301', type: 'Lecture' as const },
          { id: `s-w-${d}-3`, courseId: 'c-cs311', dayOfWeek: d, startTime: '14:00', endTime: '16:00', room: 'Lab-03', type: 'Lab' as const },
        ];
      }
      return [
        { id: `s-w-${d}-1`, courseId: 'c-cs301', dayOfWeek: d, startTime: '09:00', endTime: '10:00', room: 'LH-201', type: 'Lecture' as const },
        { id: `s-w-${d}-2`, courseId: 'c-cs302', dayOfWeek: d, startTime: '10:00', endTime: '11:00', room: 'LH-204', type: 'Lecture' as const },
        { id: `s-w-${d}-3`, courseId: 'c-cs303', dayOfWeek: d, startTime: '11:15', endTime: '12:15', room: 'LH-202', type: 'Lecture' as const },
        { id: `s-w-${d}-4`, courseId: 'c-cs304', dayOfWeek: d, startTime: '13:30', endTime: '14:30', room: 'LH-301', type: 'Lecture' as const },
        { id: `s-w-${d}-5`, courseId: 'c-cs305', dayOfWeek: d, startTime: '14:30', endTime: '15:30', room: 'LH-202', type: 'Lecture' as const },
      ];
    })),
  ];

  // If today is Sunday, add a specialWorkingDay so Today's Classes shows the 3 cards cleanly
  const specialWorkingDays =
    todayDow === 0
      ? [
          {
            id: 'sp-demo-today',
            date: todayStr,
            title: 'Makeup Teaching Day',
            followsDayOfWeek: 1,
          },
        ]
      : [];

  const workingDays = todayDow === 6 ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];

  return {
    config: {
      name: 'CSE Sem 5 (Demo)',
      startDate: startStr,
      endDate: endStr,
      targetPercentage: MANDATORY_ATTENDANCE_PERCENTAGE,
      workingDays,
    },
    courses,
    slots,
    overrides: [],
    extraClasses: [],
    holidays: [
      {
        id: 'h-demo-1',
        startDate: formatLocalDate(addDays(today, 14)),
        endDate: formatLocalDate(addDays(today, 14)),
        title: 'Annual Tech Fest',
        kind: 'fest',
      },
    ],
    specialWorkingDays,
    isDemo: true,
    monetize: { ...DEFAULT_MONETIZE_CONFIG },
  };
}
