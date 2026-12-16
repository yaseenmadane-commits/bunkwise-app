import {
  AppState,
  Course,
  CourseStats,
  EffectiveClassInstance,
  Holiday,
  SemesterSummary,
  SpecialWorkingDay,
} from '../types/attendance';

export function parseLocalDate(dateStr: string): Date {
  if (!dateStr || typeof dateStr !== 'string') return new Date();
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!Number.isFinite(y) || y < 1900) return new Date();
  return new Date(
    y,
    (Number.isFinite(m) && m >= 1 ? m : 1) - 1,
    Number.isFinite(d) && d >= 1 ? d : 1
  );
}

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToStr(dateStr: string, days: number): string {
  const dt = parseLocalDate(dateStr);
  dt.setDate(dt.getDate() + days);
  return formatLocalDate(dt);
}

export function addMonthsToStr(dateStr: string, months: number): string {
  const dt = parseLocalDate(dateStr);
  const originalDay = dt.getDate();
  dt.setDate(1);
  dt.setMonth(dt.getMonth() + months);
  const maxDayInTargetMonth = new Date(
    dt.getFullYear(),
    dt.getMonth() + 1,
    0
  ).getDate();
  dt.setDate(Math.min(originalDay, maxDayInTargetMonth));
  return formatLocalDate(dt);
}

export function enumerateDates(startDate: string, endDate: string): string[] {
  if (!startDate || !endDate || startDate > endDate) return [];
  const result: string[] = [];
  const cursor = parseLocalDate(startDate);
  const end = parseLocalDate(endDate);
  let guard = 0;
  while (cursor <= end && guard < 600) {
    result.push(formatLocalDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
    guard++;
  }
  return result;
}

export function findHolidayForDate(
  dateStr: string,
  holidays: Holiday[]
): Holiday | undefined {
  return holidays.find((h) => dateStr >= h.startDate && dateStr <= h.endDate);
}

export function findSpecialWorkingDay(
  dateStr: string,
  specialDays?: SpecialWorkingDay[]
): SpecialWorkingDay | undefined {
  return specialDays?.find((d) => d.date === dateStr);
}

export function getEffectiveClassesForDate(
  dateStr: string,
  state: AppState
): {
  holiday?: Holiday;
  specialWorkingDay?: SpecialWorkingDay;
  classes: EffectiveClassInstance[];
} {
  const holiday = findHolidayForDate(dateStr, state.holidays);
  const specialWorkingDay = findSpecialWorkingDay(
    dateStr,
    state.specialWorkingDays
  );
  const dow = parseLocalDate(dateStr).getDay();
  const isWithinSemester =
    dateStr >= state.config.startDate && dateStr <= state.config.endDate;
  const isWorkingDay = state.config.workingDays.includes(dow);

  const courseMap = new Map<string, Course>(
    state.courses.map((c) => [c.id, c])
  );

  const instances: EffectiveClassInstance[] = [];

  if (isWithinSemester && !holiday && (isWorkingDay || specialWorkingDay)) {
    const effectiveDow = specialWorkingDay
      ? specialWorkingDay.followsDayOfWeek
      : dow;
    const daySlots = state.slots.filter((s) => s.dayOfWeek === effectiveDow);
    for (const slot of daySlots) {
      const course = courseMap.get(slot.courseId);
      if (!course) continue;
      const override = state.overrides.find(
        (o) => o.date === dateStr && o.slotId === slot.id
      );
      const status = override ? override.status : 'present';
      instances.push({
        instanceId: `sched-${dateStr}-${slot.id}`,
        kind: 'scheduled',
        slotId: slot.id,
        courseId: course.id,
        course,
        date: dateStr,
        startTime: slot.startTime,
        endTime: slot.endTime,
        room: slot.room || course.room,
        type: slot.type || course.type,
        status,
        isAutoPresent: !override,
        note: override?.note || specialWorkingDay?.title,
        rescheduledToDate: override?.rescheduledToDate,
        rescheduledToTime: override?.rescheduledToTime,
      });
    }
  }

  // Extra or rescheduled-in classes always apply even if outside regular working days
  const dayExtras = state.extraClasses.filter((e) => e.date === dateStr);
  for (const extra of dayExtras) {
    const course = courseMap.get(extra.courseId);
    if (!course) continue;
    instances.push({
      instanceId: `extra-${extra.id}`,
      kind: 'extra',
      extraId: extra.id,
      courseId: course.id,
      course,
      date: dateStr,
      startTime: extra.startTime,
      endTime: extra.endTime,
      room: extra.room || course.room,
      type: extra.type || course.type,
      status: extra.status,
      isAutoPresent: extra.status === 'present',
      reason: extra.reason,
    });
  }

  instances.sort((a, b) => a.startTime.localeCompare(b.startTime));

  return { holiday, specialWorkingDay, classes: instances };
}

export function calculateCourseStats(
  course: Course,
  state: AppState,
  referenceDateStr: string
): CourseStats {
  const { startDate, endDate, targetPercentage, workingDays } = state.config;
  const allDates = enumerateDates(startDate, endDate);

  const courseSlots = state.slots.filter((s) => s.courseId === course.id);
  const slotMapByDow = new Map<number, typeof courseSlots>();
  for (const slot of courseSlots) {
    const arr = slotMapByDow.get(slot.dayOfWeek) || [];
    arr.push(slot);
    slotMapByDow.set(slot.dayOfWeek, arr);
  }

  let heldSoFar = 0;
  let attendedSoFar = 0;
  let absentSoFar = 0;
  let odSoFar = 0;
  let cancelledCount = 0;
  let rescheduledCount = 0;
  let extraCount = 0;
  let totalSemesterClasses = 0;
  let courseStreak = 0;

  const baseline = course.baseline;
  const baselineCutoff = baseline?.asOfDate;

  if (baseline) {
    const baseHeld = Math.max(0, Math.round(baseline.held));
    const baseAtt = Math.max(0, Math.min(baseHeld, Math.round(baseline.attended)));
    const baseAbs = baseHeld - baseAtt;
    totalSemesterClasses += baseHeld;
    if (!baselineCutoff || baselineCutoff <= referenceDateStr) {
      heldSoFar += baseHeld;
      attendedSoFar += baseAtt;
      absentSoFar += baseAbs;
      courseStreak = baseAbs === 0 ? baseAtt : Math.max(0, Math.min(baseAtt, baseAbs === 1 ? Math.floor(baseAtt / 4) : 1));
    }
  }

  for (const dateStr of allDates) {
    // Classes on or before baselineCutoff are represented by the ERP baseline
    if (baselineCutoff && dateStr <= baselineCutoff) continue;

    const isHoliday = !!findHolidayForDate(dateStr, state.holidays);
    const specialDay = findSpecialWorkingDay(
      dateStr,
      state.specialWorkingDays
    );
    const dow = parseLocalDate(dateStr).getDay();
    const isPastOrToday = dateStr <= referenceDateStr;

    if (!isHoliday && (workingDays.includes(dow) || specialDay)) {
      const effectiveDow = specialDay ? specialDay.followsDayOfWeek : dow;
      const slotsForDay = slotMapByDow.get(effectiveDow) || [];
      for (const slot of slotsForDay) {
        const override = state.overrides.find(
          (o) => o.date === dateStr && o.slotId === slot.id
        );
        const status = override ? override.status : 'present';

        if (status === 'cancelled') {
          cancelledCount++;
          continue;
        }
        if (status === 'rescheduled_out') {
          rescheduledCount++;
          continue;
        }

        totalSemesterClasses++;
        if (isPastOrToday) {
          heldSoFar++;
          if (status === 'absent') {
            absentSoFar++;
            courseStreak = 0;
          } else if (status === 'od') {
            odSoFar++;
            attendedSoFar++;
            courseStreak++;
          } else {
            attendedSoFar++;
            courseStreak++;
          }
        }
      }
    }
  }

  // Add extra / rescheduled-to classes for this course within semester
  const courseExtras = state.extraClasses
    .filter(
      (e) =>
        e.courseId === course.id &&
        e.date >= startDate &&
        e.date <= endDate &&
        (!baselineCutoff || e.date > baselineCutoff)
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  for (const extra of courseExtras) {
    if (extra.status === 'cancelled') {
      cancelledCount++;
      continue;
    }
    extraCount++;
    totalSemesterClasses++;
    if (extra.date <= referenceDateStr) {
      heldSoFar++;
      if (extra.status === 'absent') {
        absentSoFar++;
        courseStreak = 0;
      } else if (extra.status === 'od') {
        odSoFar++;
        attendedSoFar++;
        courseStreak++;
      } else {
        attendedSoFar++;
        courseStreak++;
      }
    }
  }

  const remainingClasses = Math.max(0, totalSemesterClasses - heldSoFar);
  const currentPercent = heldSoFar > 0 ? (attendedSoFar / heldSoFar) * 100 : 100;
  const maxPossiblePercent =
    totalSemesterClasses > 0
      ? ((attendedSoFar + remainingClasses) / totalSemesterClasses) * 100
      : 100;
  const minIfSkipAllPercent =
    totalSemesterClasses > 0 ? (attendedSoFar / totalSemesterClasses) * 100 : 100;

  const target = Math.round(targetPercentage);

  // Exact integer inequality: 100 * attendedSoFar >= target * (heldSoFar + k)
  let bunkBudgetNow = 0;
  if (heldSoFar > 0 && 100 * attendedSoFar >= target * heldSoFar && target > 0) {
    const rawNow = Math.floor((100 * attendedSoFar - target * heldSoFar) / target);
    bunkBudgetNow = Math.max(0, Math.min(remainingClasses, rawNow));
  }

  // Exact integer inequality: 100 * (attendedSoFar + remainingClasses - x) >= target * totalSemesterClasses
  const rawSemBunksLeft = Math.floor(
    (100 * (attendedSoFar + remainingClasses) - target * totalSemesterClasses) / 100
  );
  const totalSemBunksLeft = Math.max(
    0,
    Math.min(remainingClasses, rawSemBunksLeft)
  );

  const isRecoverableInSem =
    totalSemesterClasses === 0 ||
    100 * (attendedSoFar + remainingClasses) >= target * totalSemesterClasses;

  const minClassesToAttendSem = isRecoverableInSem
    ? Math.max(0, remainingClasses - totalSemBunksLeft)
    : remainingClasses;

  // Exact integer inequality: 100 * (attendedSoFar + k) >= target * (heldSoFar + k)
  let classesNeededToRecover = 0;
  if (heldSoFar > 0 && 100 * attendedSoFar < target * heldSoFar) {
    if (target >= 100) {
      classesNeededToRecover = remainingClasses;
    } else {
      classesNeededToRecover = Math.max(
        0,
        Math.ceil((target * heldSoFar - 100 * attendedSoFar) / (100 - target))
      );
    }
  }

  let statusLabel: 'Safe' | 'Borderline' | 'Shortage' = 'Safe';
  if (heldSoFar > 0) {
    if (100 * attendedSoFar < target * heldSoFar) {
      statusLabel = 'Shortage';
    } else if (currentPercent < target + 4) {
      statusLabel = 'Borderline';
    }
  }

  return {
    course,
    heldSoFar,
    attendedSoFar,
    absentSoFar,
    odSoFar,
    cancelledCount,
    rescheduledCount,
    extraCount,
    totalSemesterClasses,
    remainingClasses,
    currentPercent,
    maxPossiblePercent,
    minIfSkipAllPercent,
    bunkBudgetNow,
    totalSemBunksLeft,
    minClassesToAttendSem,
    classesNeededToRecover,
    isRecoverableInSem,
    courseStreak,
    statusLabel,
  };
}

export function calculateAllCourseStats(
  state: AppState,
  referenceDateStr: string
): CourseStats[] {
  return state.courses.map((c) =>
    calculateCourseStats(c, state, referenceDateStr)
  );
}

export function calculateSemesterSummary(
  state: AppState,
  courseStats: CourseStats[],
  referenceDateStr: string
): SemesterSummary {
  const odSoFar = courseStats.reduce((sum, s) => sum + s.odSoFar, 0);
  const cancelledCount = courseStats.reduce((sum, s) => sum + s.cancelledCount, 0);
  const combinedSafeBunks = courseStats.reduce(
    (sum, s) => sum + s.bunkBudgetNow,
    0
  );
  const totalAttendedUnits = courseStats.reduce(
    (sum, s) => sum + s.attendedSoFar,
    0
  );
  const totalHeldUnits = courseStats.reduce((sum, s) => sum + s.heldSoFar, 0);
  const overallAveragePercent =
    totalHeldUnits > 0 ? (totalAttendedUnits / totalHeldUnits) * 100 : 100;

  let streakDays = 0;
  const allPastDates = enumerateDates(
    state.config.startDate,
    referenceDateStr <= state.config.endDate
      ? referenceDateStr
      : state.config.endDate
  ).reverse();

  for (const dateStr of allPastDates) {
    const { holiday, classes } = getEffectiveClassesForDate(dateStr, state);
    if (holiday) continue;
    const conducted = classes.filter(
      (c) => c.status !== 'cancelled' && c.status !== 'rescheduled_out'
    );
    if (conducted.length === 0) continue;
    const hadAbsence = conducted.some((c) => c.status === 'absent');
    if (hadAbsence) break;
    streakDays++;
  }

  const totalDays = Math.max(
    1,
    enumerateDates(state.config.startDate, state.config.endDate).length
  );
  const elapsedDays =
    referenceDateStr < state.config.startDate
      ? 0
      : Math.min(
          totalDays,
          enumerateDates(state.config.startDate, referenceDateStr).length
        );
  const semesterProgressPercent = Math.round((elapsedDays / totalDays) * 100);
  const totalWeeks = Math.max(1, Math.ceil(totalDays / 7));
  const currentWeek = Math.max(
    1,
    Math.min(totalWeeks, Math.ceil(elapsedDays / 7) || 1)
  );

  const coursesBelowTarget = courseStats.filter(
    (s) => s.heldSoFar > 0 && s.currentPercent < state.config.targetPercentage
  ).length;
  const totalCourses = courseStats.length;
  const coursesMeetingTarget = Math.max(0, totalCourses - coursesBelowTarget);

  return {
    odSoFar,
    cancelledCount,
    streakDays,
    semesterProgressPercent,
    currentWeek,
    totalWeeks,
    totalCourses,
    coursesMeetingTarget,
    coursesBelowTarget,
    combinedSafeBunks,
    totalAttendedUnits,
    totalHeldUnits,
    overallAveragePercent,
  };
}

export function simulateAttendance(
  heldSoFar: number,
  attendedSoFar: number,
  extraAttends: number,
  extraSkips: number
): number {
  const newHeld = heldSoFar + extraAttends + extraSkips;
  const newAttended = attendedSoFar + extraAttends;
  if (newHeld <= 0) return 100;
  return (newAttended / newHeld) * 100;
}

export function calculateSimulatedProjection(
  heldSoFar: number,
  attendedSoFar: number,
  totalSemesterClasses: number,
  _remainingClasses: number,
  targetPercentage: number,
  extraAttends: number,
  extraSkips: number
): {
  percent: number;
  bunkBudgetNow: number;
  totalSemBunksLeft: number;
  minClassesToAttendSem: number;
  classesNeededToRecover: number;
  isRecoverableInSem: boolean;
  maxPossiblePercent: number;
  minIfSkipAllPercent: number;
  simRemaining: number;
  simTotal: number;
} {
  const target = Math.round(targetPercentage);
  const simHeld = heldSoFar + extraAttends + extraSkips;
  const simAttended = attendedSoFar + extraAttends;
  const simTotal = Math.max(totalSemesterClasses, simHeld);
  const simRemaining = Math.max(0, simTotal - simHeld);
  const percent = simHeld > 0 ? (simAttended / simHeld) * 100 : 100;
  const maxPossiblePercent =
    simTotal > 0 ? ((simAttended + simRemaining) / simTotal) * 100 : 100;
  const minIfSkipAllPercent =
    simTotal > 0 ? (simAttended / simTotal) * 100 : 100;

  let bunkBudgetNow = 0;
  if (simHeld > 0 && 100 * simAttended >= target * simHeld && target > 0) {
    const rawNow = Math.floor((100 * simAttended - target * simHeld) / target);
    bunkBudgetNow = Math.max(0, Math.min(simRemaining, rawNow));
  }

  const rawSemBunksLeft = Math.floor(
    (100 * (simAttended + simRemaining) - target * simTotal) / 100
  );
  const totalSemBunksLeft = Math.max(0, Math.min(simRemaining, rawSemBunksLeft));
  const isRecoverableInSem =
    simTotal === 0 || 100 * (simAttended + simRemaining) >= target * simTotal;
  const minClassesToAttendSem = isRecoverableInSem
    ? Math.max(0, simRemaining - totalSemBunksLeft)
    : simRemaining;

  let classesNeededToRecover = 0;
  if (simHeld > 0 && 100 * simAttended < target * simHeld) {
    classesNeededToRecover =
      target >= 100
        ? simRemaining
        : Math.max(
            0,
            Math.ceil((target * simHeld - 100 * simAttended) / (100 - target))
          );
  }

  return {
    percent,
    bunkBudgetNow,
    totalSemBunksLeft,
    minClassesToAttendSem,
    classesNeededToRecover,
    isRecoverableInSem,
    maxPossiblePercent,
    minIfSkipAllPercent,
    simRemaining,
    simTotal,
  };
}

export interface TrendPoint {
  key: string;
  label: string;
  fullDate: string;
  cumulativePercent: number;
  periodPercent: number;
  attended: number;
  held: number;
  absent: number;
  cumulativeAttended: number;
  cumulativeHeld: number;
  deltaFromPrev: number;
}

export function calculateAttendanceTrends(
  state: AppState,
  referenceDateStr: string,
  courseId: string,
  granularity: 'daily' | 'weekly' = 'daily'
): TrendPoint[] {
  if (!courseId) return [];
  const endBound =
    referenceDateStr <= state.config.endDate
      ? referenceDateStr
      : state.config.endDate;
  const dates = enumerateDates(state.config.startDate, endBound);
  if (dates.length === 0) return [];

  if (granularity === 'daily') {
    const points: TrendPoint[] = [];
    let cumAttended = 0;
    let cumHeld = 0;
    let prevCumPct = 100;

    for (const dateStr of dates) {
      const { holiday, classes } = getEffectiveClassesForDate(dateStr, state);
      if (holiday) continue;

      const filtered = classes.filter(
        (c) =>
          c.status !== 'cancelled' &&
          c.status !== 'rescheduled_out' &&
          c.courseId === courseId
      );

      if (filtered.length === 0) continue;

      const dayHeld = filtered.length;
      const dayAbsent = filtered.filter((c) => c.status === 'absent').length;
      const dayAttended = dayHeld - dayAbsent;

      cumAttended += dayAttended;
      cumHeld += dayHeld;

      const cumulativePercent = Number(
        ((cumAttended / cumHeld) * 100).toFixed(1)
      );
      const periodPercent = Number(((dayAttended / dayHeld) * 100).toFixed(1));
      const deltaFromPrev =
        points.length === 0
          ? 0
          : Number((cumulativePercent - prevCumPct).toFixed(1));
      prevCumPct = cumulativePercent;

      const dt = parseLocalDate(dateStr);
      const shortLabel = dt.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
      });

      points.push({
        key: dateStr,
        label: shortLabel,
        fullDate: dateStr,
        cumulativePercent,
        periodPercent,
        attended: dayAttended,
        held: dayHeld,
        absent: dayAbsent,
        cumulativeAttended: cumAttended,
        cumulativeHeld: cumHeld,
        deltaFromPrev,
      });
    }
    return points;
  }

  // Weekly aggregation
  const points: TrendPoint[] = [];
  let cumAttended = 0;
  let cumHeld = 0;
  let prevCumPct = 100;

  for (let i = 0; i < dates.length; i += 7) {
    const chunk = dates.slice(i, i + 7);
    let wkAttended = 0;
    let wkHeld = 0;
    let wkAbsent = 0;

    for (const dateStr of chunk) {
      const { holiday, classes } = getEffectiveClassesForDate(dateStr, state);
      if (holiday) continue;

      const filtered = classes.filter(
        (c) =>
          c.status !== 'cancelled' &&
          c.status !== 'rescheduled_out' &&
          c.courseId === courseId
      );
      if (filtered.length === 0) continue;

      const dayAbsent = filtered.filter((c) => c.status === 'absent').length;
      wkHeld += filtered.length;
      wkAbsent += dayAbsent;
      wkAttended += filtered.length - dayAbsent;
    }

    if (wkHeld === 0) continue;

    cumAttended += wkAttended;
    cumHeld += wkHeld;

    const cumulativePercent = Number(
      ((cumAttended / cumHeld) * 100).toFixed(1)
    );
    const periodPercent = Number(((wkAttended / wkHeld) * 100).toFixed(1));
    const deltaFromPrev =
      points.length === 0
        ? 0
        : Number((cumulativePercent - prevCumPct).toFixed(1));
    prevCumPct = cumulativePercent;

    const weekNum = Math.floor(i / 7) + 1;
    points.push({
      key: `wk-${weekNum}`,
      label: `Wk ${weekNum}`,
      fullDate: `${chunk[0]} to ${chunk[chunk.length - 1]}`,
      cumulativePercent,
      periodPercent,
      attended: wkAttended,
      held: wkHeld,
      absent: wkAbsent,
      cumulativeAttended: cumAttended,
      cumulativeHeld: cumHeld,
      deltaFromPrev,
    });
  }

  return points;
}

export const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_FULL_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
