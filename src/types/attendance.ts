export type ClassType = 'Lecture' | 'Lab' | 'Tutorial';

export type AttendanceStatus =
  | 'present'
  | 'absent'
  | 'od' // On Duty / Medical Leave — counts as attended
  | 'cancelled' // Class cancelled — excluded from total conducted
  | 'rescheduled_out'; // Moved to another slot/date — excluded from original slot

export interface CourseBaseline {
  attended: number;
  held: number;
  asOfDate: string; // YYYY-MM-DD — classes on or before this date use this baseline
}

export interface Course {
  id: string;
  code: string;
  name: string;
  type: ClassType;
  color: string; // Hex accent for subtle course bar / marker
  room?: string;
  instructor?: string;
  weightPerClass: number; // Default 1; Labs can be 1 session or 2 hours
  baseline?: CourseBaseline;
}

export interface TimetableSlot {
  id: string;
  courseId: string;
  dayOfWeek: number; // 0 = Sun, 1 = Mon ... 6 = Sat
  startTime: string; // "09:00"
  endTime: string; // "10:00"
  room?: string;
  type: ClassType;
}

export interface ClassOverride {
  id: string;
  date: string; // YYYY-MM-DD
  slotId: string;
  courseId: string;
  status: AttendanceStatus;
  note?: string;
  rescheduledToDate?: string;
  rescheduledToTime?: string;
}

export interface ExtraClass {
  id: string;
  date: string; // YYYY-MM-DD
  courseId: string;
  startTime: string;
  endTime: string;
  room?: string;
  type: ClassType;
  status: 'present' | 'absent' | 'od' | 'cancelled';
  reason?: string;
  sourceOverrideId?: string;
}

export interface Holiday {
  id: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  title: string;
  kind: 'holiday' | 'exam' | 'fest';
}

export interface SpecialWorkingDay {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  followsDayOfWeek: number; // 0=Sun..6=Sat
}

export interface SemesterConfig {
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  targetPercentage: number; // 85% mandatory
  workingDays: number[]; // e.g., [1, 2, 3, 4, 5] or [1, 2, 3, 4, 5, 6]
}

export type AdDisplayMode = 'sponsor' | 'adsense' | 'both' | 'off';

export interface MonetizeConfig {
  showSponsoredBanner: boolean;
  sponsorTitle: string;
  sponsorCta: string;
  sponsorUrl: string;
  sponsorTag: string;
  affiliateEnabled: boolean;
  upiHandle: string;
  proPdfWatermark: boolean;
  adMode?: AdDisplayMode;
  adsenseClientId?: string;
  adsenseSlotId?: string;
}

export interface AppState {
  config: SemesterConfig;
  courses: Course[];
  slots: TimetableSlot[];
  overrides: ClassOverride[];
  extraClasses: ExtraClass[];
  holidays: Holiday[];
  specialWorkingDays?: SpecialWorkingDay[];
  isDemo?: boolean;
  monetize?: MonetizeConfig;
}

export interface EffectiveClassInstance {
  instanceId: string;
  kind: 'scheduled' | 'extra';
  slotId?: string;
  extraId?: string;
  courseId: string;
  course: Course;
  date: string;
  startTime: string;
  endTime: string;
  room?: string;
  type: ClassType;
  status: AttendanceStatus;
  isAutoPresent: boolean;
  note?: string;
  rescheduledToDate?: string;
  rescheduledToTime?: string;
  reason?: string;
}

export interface CourseStats {
  course: Course;
  heldSoFar: number;
  attendedSoFar: number;
  absentSoFar: number;
  odSoFar: number;
  cancelledCount: number;
  rescheduledCount: number;
  extraCount: number;
  totalSemesterClasses: number;
  remainingClasses: number;
  currentPercent: number;
  maxPossiblePercent: number;
  minIfSkipAllPercent: number;
  bunkBudgetNow: number; // Consecutive upcoming classes safe to skip right now while staying >= target
  totalSemBunksLeft: number; // Total remaining classes safe to miss across rest of semester while finishing >= target
  minClassesToAttendSem: number; // Minimum remaining classes needed to finish semester >= target
  classesNeededToRecover: number; // Consecutive classes needed to hit target right now
  isRecoverableInSem: boolean; // Whether maxPossiblePercent >= target
  courseStreak: number; // Consecutive recent attended sessions without absence
  statusLabel: 'Safe' | 'Borderline' | 'Shortage';
}

export interface SemesterSummary {
  odSoFar: number;
  cancelledCount: number;
  streakDays: number;
  semesterProgressPercent: number;
  currentWeek: number;
  totalWeeks: number;
  totalCourses: number;
  coursesMeetingTarget: number;
  coursesBelowTarget: number;
  combinedSafeBunks: number;
  totalAttendedUnits: number;
  totalHeldUnits: number;
  overallAveragePercent: number;
}
