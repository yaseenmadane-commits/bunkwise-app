import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CalendarDays,
  Camera,
  Cloud,
  Coins,
  Link2,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Settings,
  Share2,
  Sparkles,
  Sun,
  Wand2,
  X,
} from 'lucide-react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  AppState,
  ClassType,
  Course,
  CourseStats,
  EffectiveClassInstance,
  Holiday,
  MonetizeConfig,
  SemesterConfig,
  SpecialWorkingDay,
  TimetableSlot,
} from './types/attendance';
import {
  createEmptyState,
  createSampleEngineeringState,
  DEFAULT_MONETIZE_CONFIG,
  getTodayStr,
  MANDATORY_ATTENDANCE_PERCENTAGE,
} from './data/sampleSemester';
import {
  calculateAllCourseStats,
  calculateSemesterSummary,
} from './utils/attendanceEngine';
import { BunkNavTab, TodayView } from './components/TodayView';
import { ScanHubView } from './components/ScanHubView';
import { WhatIfView } from './components/WhatIfView';
import { TimetableAndCoursesView } from './components/TimetableAndCoursesView';
import { MonetizeView } from './components/MonetizeView';
import { PlannerView } from './components/PlannerView';
import { TimetableScannerModal } from './components/TimetableScannerModal';
import { CalendarScannerModal } from './components/CalendarScannerModal';
import {
  AddExtraClassModal,
  RescheduleModal,
} from './components/RescheduleModal';
import { SyncBaselineModal } from './components/SyncBaselineModal';
import { ShareModal } from './components/ShareModal';
import { SettingsModal } from './components/SettingsModal';
import { LegalDocsModal, LegalDocTab } from './components/LegalDocsModal';
import { resolveEffectiveAdConfig } from './components/AdBanner';
import { OfflineIndicator } from './components/PWAInstallBanner';
import {
  auth,
  ensureUserProfile,
  isOwnerUser,
  loadCloudSemester,
  loadGlobalMonetizeConfig,
  saveCloudSemester,
  saveGlobalMonetizeConfig,
  signInWithGoogle,
  signOutUser,
} from './firebase';

const STORAGE_KEY = 'bunk_state_v2';
const LEGACY_STORAGE_KEY = 'skipsafe_state_v1';
const THEME_KEY = 'skipsafe_theme_v1';

function normalizeAppState(parsed: Partial<AppState>): AppState {
  const fallback = createEmptyState();
  const cfg = parsed.config;
  const startDate =
    cfg?.startDate && /^\d{4}-\d{2}-\d{2}$/.test(cfg.startDate)
      ? cfg.startDate
      : fallback.config.startDate;
  const endDate =
    cfg?.endDate && /^\d{4}-\d{2}-\d{2}$/.test(cfg.endDate)
      ? cfg.endDate
      : fallback.config.endDate;

  return {
    config: {
      name:
        typeof cfg?.name === 'string' && cfg.name.trim()
          ? cfg.name
          : fallback.config.name,
      startDate,
      endDate: endDate >= startDate ? endDate : startDate,
      targetPercentage: MANDATORY_ATTENDANCE_PERCENTAGE,
      workingDays:
        Array.isArray(cfg?.workingDays) && cfg.workingDays.length > 0
          ? cfg.workingDays
          : fallback.config.workingDays,
    },
    courses: Array.isArray(parsed.courses) ? parsed.courses : [],
    slots: Array.isArray(parsed.slots) ? parsed.slots : [],
    holidays: Array.isArray(parsed.holidays) ? parsed.holidays : [],
    specialWorkingDays: Array.isArray(parsed.specialWorkingDays)
      ? parsed.specialWorkingDays
      : [],
    overrides: Array.isArray(parsed.overrides) ? parsed.overrides : [],
    extraClasses: Array.isArray(parsed.extraClasses) ? parsed.extraClasses : [],
    isDemo: typeof parsed.isDemo === 'boolean' ? parsed.isDemo : false,
    monetize: parsed.monetize
      ? { ...DEFAULT_MONETIZE_CONFIG, ...parsed.monetize }
      : { ...DEFAULT_MONETIZE_CONFIG },
  };
}

function loadInitialState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AppState>;
      if (parsed && parsed.config && Array.isArray(parsed.courses)) {
        // If prior empty placeholder existed before demo mode was added, load CSE Sem 5 Demo
        if (parsed.courses.length === 0 && parsed.isDemo === undefined) {
          return createSampleEngineeringState();
        }
        return normalizeAppState(parsed);
      }
    }
    const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const parsed = JSON.parse(legacy) as Partial<AppState>;
      if (parsed && parsed.config && Array.isArray(parsed.courses) && parsed.courses.length > 0) {
        return normalizeAppState(parsed);
      }
    }
  } catch {
    // ignore storage errors
  }
  return createSampleEngineeringState();
}

function loadInitialTheme(): 'dark' | 'light' {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch {
    // ignore
  }
  return 'dark';
}

function buildSyncFingerprint(s: AppState): string {
  return JSON.stringify({
    config: s.config,
    courses: s.courses,
    slots: s.slots,
    overrides: s.overrides,
    extraClasses: s.extraClasses,
    holidays: s.holidays,
    specialWorkingDays: s.specialWorkingDays || [],
    isDemo: Boolean(s.isDemo),
  });
}

export default function App() {
  const [state, setState] = useState<AppState>(loadInitialState);
  const [theme, setTheme] = useState<'dark' | 'light'>(loadInitialTheme);
  const [activeTab, setActiveTab] = useState<BunkNavTab>('dashboard');
  const todayStr = useMemo(() => getTodayStr(), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<
    'local' | 'syncing' | 'synced' | 'error'
  >('local');

  const stateRef = useRef(state);
  stateRef.current = state;
  const cloudDocExistsRef = useRef(false);
  const skipNextCloudSaveRef = useRef(false);
  const lastCloudFingerprintRef = useRef('');

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScannerOpen, setIsScannerOpen] = useState(false);
  const [isCalendarScannerOpen, setIsCalendarScannerOpen] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] =
    useState<EffectiveClassInstance | null>(null);
  const [isAddExtraOpen, setIsAddExtraOpen] = useState(false);
  const [baselineTarget, setBaselineTarget] = useState<CourseStats | null>(null);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [legalDocTab, setLegalDocTab] = useState<LegalDocTab | null>(() => {
    const p = window.location.pathname.toLowerCase();
    if (p === '/privacy' || p === '/privacy-policy') return 'privacy';
    if (p === '/terms' || p === '/terms-of-use') return 'terms';
    if (p === '/about') return 'about';
    if (p === '/contact') return 'contact';
    return null;
  });

  const isOwner = useMemo(() => isOwnerUser(user), [user]);
  const effectiveAdConfig = useMemo(
    () => resolveEffectiveAdConfig(state.monetize),
    [state.monetize]
  );

  // Dynamically load Google AdSense script + meta tag when a valid ca-pub ID is configured
  useEffect(() => {
    const clientId = effectiveAdConfig.clientId;
    if (!clientId || effectiveAdConfig.adMode === 'off') return;

    let meta = document.querySelector(
      'meta[name="google-adsense-account"]'
    ) as HTMLMetaElement | null;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'google-adsense-account';
      document.head.appendChild(meta);
    }
    meta.content = clientId;

    const existingScript = document.querySelector(
      'script[data-bunkwise-adsense="true"]'
    ) as HTMLScriptElement | null;
    const expectedSrc = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
    if (!existingScript) {
      const script = document.createElement('script');
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.dataset.bunkwiseAdsense = 'true';
      script.src = expectedSrc;
      document.head.appendChild(script);
    } else if (existingScript.src !== expectedSrc) {
      existingScript.src = expectedSrc;
    }
  }, [effectiveAdConfig.clientId, effectiveAdConfig.adMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota errors
    }
  }, [state]);

  // Load owner-configured sponsor banner settings once at startup
  useEffect(() => {
    let active = true;
    void loadGlobalMonetizeConfig().then((cfg) => {
      if (!active || !cfg) return;
      skipNextCloudSaveRef.current = true;
      setState((prev) => ({
        ...prev,
        monetize: cfg,
      }));
    });
    return () => {
      active = false;
    };
  }, []);

  // Auth readiness gate & cloud semester hydration
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser || !nextUser.emailVerified) {
        cloudDocExistsRef.current = false;
        lastCloudFingerprintRef.current = '';
        setCloudSyncStatus('local');
        return;
      }

      setCloudSyncStatus('syncing');
      void (async () => {
        try {
          await ensureUserProfile(nextUser);
          const cloud = await loadCloudSemester(nextUser);
          cloudDocExistsRef.current = cloud.exists;
          const localCurrent = stateRef.current;

          if (cloud.exists && cloud.state) {
            const cloudNormalized = normalizeAppState({
              ...cloud.state,
              monetize: localCurrent.monetize,
            });
            const localHasRealData =
              !localCurrent.isDemo && localCurrent.courses.length > 0;
            const cloudIsOnlyDemo = Boolean(cloudNormalized.isDemo);

            if (localHasRealData && cloudIsOnlyDemo) {
              await saveCloudSemester(nextUser, localCurrent, true);
              lastCloudFingerprintRef.current = buildSyncFingerprint(localCurrent);
            } else {
              skipNextCloudSaveRef.current = true;
              lastCloudFingerprintRef.current = buildSyncFingerprint(cloudNormalized);
              setState(cloudNormalized);
            }
          } else {
            await saveCloudSemester(nextUser, localCurrent, false);
            cloudDocExistsRef.current = true;
            lastCloudFingerprintRef.current = buildSyncFingerprint(localCurrent);
          }
          setCloudSyncStatus('synced');
          setAuthNotice(null);
        } catch (err) {
          console.error('Cloud semester sync error:', err);
          setCloudSyncStatus('error');
        }
      })();
    });
    return unsubscribe;
  }, []);

  // Debounced cloud persistence whenever user edits attendance/courses/settings
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    const fingerprint = buildSyncFingerprint(state);
    if (skipNextCloudSaveRef.current) {
      skipNextCloudSaveRef.current = false;
      lastCloudFingerprintRef.current = fingerprint;
      return;
    }
    if (fingerprint === lastCloudFingerprintRef.current) {
      return;
    }

    setCloudSyncStatus('syncing');
    const timer = window.setTimeout(() => {
      void saveCloudSemester(user, state, cloudDocExistsRef.current)
        .then(() => {
          cloudDocExistsRef.current = true;
          lastCloudFingerprintRef.current = fingerprint;
          setCloudSyncStatus('synced');
        })
        .catch((err) => {
          console.error('Failed to save semester to cloud:', err);
          setCloudSyncStatus('error');
        });
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [state, authReady, user]);

  // Prevent non-owners from viewing the Monetize section
  useEffect(() => {
    if (!isOwner && activeTab === 'monetize') {
      setActiveTab('dashboard');
    }
  }, [isOwner, activeTab]);

  const handleSignInGoogle = async () => {
    setIsSigningIn(true);
    setAuthNotice(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        setAuthNotice(
          'Google sign-in popup was blocked or cancelled. If you are inside an embedded preview, open the app in a full browser tab to sign in.'
        );
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOutGoogle = async () => {
    try {
      await signOutUser();
      setCloudSyncStatus('local');
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        theme === 'dark' ? '#0B0F1A' : '#F8FAFC'
      );
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }
  }, [theme]);

  const courseStats = useMemo(
    () => calculateAllCourseStats(state, todayStr),
    [state, todayStr]
  );

  const semesterSummary = useMemo(
    () => calculateSemesterSummary(state, courseStats, todayStr),
    [state, courseStats, todayStr]
  );

  const handleSetClassStatus = (
    instance: EffectiveClassInstance,
    status: 'present' | 'absent' | 'od' | 'cancelled'
  ) => {
    if (instance.kind === 'extra' && instance.extraId) {
      setState((prev) => ({
        ...prev,
        extraClasses: prev.extraClasses.map((ex) =>
          ex.id === instance.extraId ? { ...ex, status } : ex
        ),
      }));
      return;
    }

    if (!instance.slotId) return;
    setState((prev) => {
      const remaining = prev.overrides.filter(
        (o) => !(o.date === instance.date && o.slotId === instance.slotId)
      );
      if (status === 'present') {
        return { ...prev, overrides: remaining };
      }
      return {
        ...prev,
        overrides: [
          ...remaining,
          {
            id: `ov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            date: instance.date,
            slotId: instance.slotId!,
            courseId: instance.courseId,
            status,
          },
        ],
      };
    });
  };

  const handleCancelAllDay = (
    dateStr: string,
    classes: EffectiveClassInstance[],
    restore: boolean
  ) => {
    setState((prev) => {
      let nextOverrides = [...prev.overrides];
      let nextExtras = [...prev.extraClasses];

      for (const inst of classes) {
        if (inst.kind === 'scheduled' && inst.slotId) {
          nextOverrides = nextOverrides.filter(
            (o) => !(o.date === dateStr && o.slotId === inst.slotId)
          );
          if (!restore) {
            nextOverrides.push({
              id: `ov-${Date.now()}-${inst.slotId}`,
              date: dateStr,
              slotId: inst.slotId,
              courseId: inst.courseId,
              status: 'cancelled',
              note: 'All classes cancelled today',
            });
          }
        } else if (inst.kind === 'extra' && inst.extraId) {
          nextExtras = nextExtras.map((ex) =>
            ex.id === inst.extraId
              ? { ...ex, status: restore ? 'present' : 'cancelled' }
              : ex
          );
        }
      }

      return {
        ...prev,
        overrides: nextOverrides,
        extraClasses: nextExtras,
      };
    });
  };

  const handleMarkOD = (instance: EffectiveClassInstance, note: string) => {
    if (instance.kind === 'extra' && instance.extraId) {
      setState((prev) => ({
        ...prev,
        extraClasses: prev.extraClasses.map((ex) =>
          ex.id === instance.extraId ? { ...ex, status: 'od', reason: note } : ex
        ),
      }));
      return;
    }
    if (!instance.slotId) return;
    setState((prev) => {
      const filtered = prev.overrides.filter(
        (o) => !(o.date === instance.date && o.slotId === instance.slotId)
      );
      return {
        ...prev,
        overrides: [
          ...filtered,
          {
            id: `ov-${Date.now()}`,
            date: instance.date,
            slotId: instance.slotId!,
            courseId: instance.courseId,
            status: 'od',
            note,
          },
        ],
      };
    });
  };

  const handleCancelClass = (
    instance: EffectiveClassInstance,
    note: string
  ) => {
    if (instance.kind === 'extra' && instance.extraId) {
      setState((prev) => ({
        ...prev,
        extraClasses: prev.extraClasses.map((ex) =>
          ex.id === instance.extraId
            ? { ...ex, status: 'cancelled', reason: note }
            : ex
        ),
      }));
      return;
    }
    if (!instance.slotId) return;
    setState((prev) => {
      const filtered = prev.overrides.filter(
        (o) => !(o.date === instance.date && o.slotId === instance.slotId)
      );
      return {
        ...prev,
        overrides: [
          ...filtered,
          {
            id: `ov-${Date.now()}`,
            date: instance.date,
            slotId: instance.slotId!,
            courseId: instance.courseId,
            status: 'cancelled',
            note,
          },
        ],
      };
    });
  };

  const handleRescheduleClass = (
    instance: EffectiveClassInstance,
    newDate: string,
    newStartTime: string,
    newEndTime: string,
    newCourseId: string,
    newRoom: string,
    reason: string
  ) => {
    const newOverrideId = `ov-${Date.now()}`;
    const newExtraId = `ex-${Date.now()}`;

    setState((prev) => {
      let nextOverrides = prev.overrides;
      let nextExtras = prev.extraClasses;

      if (instance.kind === 'scheduled' && instance.slotId) {
        nextOverrides = [
          ...prev.overrides.filter(
            (o) => !(o.date === instance.date && o.slotId === instance.slotId)
          ),
          {
            id: newOverrideId,
            date: instance.date,
            slotId: instance.slotId,
            courseId: instance.courseId,
            status: 'rescheduled_out',
            note: reason,
            rescheduledToDate: newDate,
            rescheduledToTime: newStartTime,
          },
        ];
      } else if (instance.kind === 'extra' && instance.extraId) {
        nextExtras = prev.extraClasses.filter(
          (ex) => ex.id !== instance.extraId
        );
      }

      const targetCourse = prev.courses.find((c) => c.id === newCourseId);
      nextExtras = [
        ...nextExtras,
        {
          id: newExtraId,
          date: newDate,
          courseId: newCourseId,
          startTime: newStartTime,
          endTime: newEndTime,
          room: newRoom || targetCourse?.room,
          type: targetCourse?.type || instance.type,
          status: 'present',
          reason,
          sourceOverrideId: newOverrideId,
        },
      ];

      return {
        ...prev,
        overrides: nextOverrides,
        extraClasses: nextExtras,
      };
    });
  };

  const handleRestoreAutoPresent = (instance: EffectiveClassInstance) => {
    if (instance.kind === 'scheduled' && instance.slotId) {
      setState((prev) => ({
        ...prev,
        overrides: prev.overrides.filter(
          (o) => !(o.date === instance.date && o.slotId === instance.slotId)
        ),
      }));
    }
  };

  const handleAddExtraClass = (payload: {
    date: string;
    courseId: string;
    startTime: string;
    endTime: string;
    room: string;
    type: ClassType;
    reason: string;
  }) => {
    setState((prev) => ({
      ...prev,
      extraClasses: [
        ...prev.extraClasses,
        {
          id: `ex-${Date.now()}`,
          date: payload.date,
          courseId: payload.courseId,
          startTime: payload.startTime,
          endTime: payload.endTime,
          room: payload.room || undefined,
          type: payload.type,
          status: 'present',
          reason: payload.reason,
        },
      ],
    }));
  };

  const handleApplyScannedTimetable = (payload: {
    courses: Course[];
    slots: TimetableSlot[];
    startDate: string;
    endDate: string;
    targetPercentage: number;
    replaceExisting: boolean;
  }) => {
    setState((prev) => {
      const hasSaturday = payload.slots.some((s) => s.dayOfWeek === 6);
      const hasSunday = payload.slots.some((s) => s.dayOfWeek === 0);
      const baseDays = payload.replaceExisting
        ? [1, 2, 3, 4, 5]
        : [...prev.config.workingDays];
      if (hasSaturday && !baseDays.includes(6)) baseDays.push(6);
      if (hasSunday && !baseDays.includes(0)) baseDays.push(0);
      const workingDays = Array.from(new Set(baseDays)).sort();

      return {
        ...prev,
        isDemo: false,
        config: {
          ...prev.config,
          name:
            prev.isDemo && payload.replaceExisting
              ? 'My Semester'
              : prev.config.name,
          startDate: payload.startDate,
          endDate: payload.endDate,
          targetPercentage: MANDATORY_ATTENDANCE_PERCENTAGE,
          workingDays,
        },
        courses: payload.replaceExisting
          ? payload.courses
          : [...prev.courses, ...payload.courses],
        slots: payload.replaceExisting
          ? payload.slots
          : [...prev.slots, ...payload.slots],
        overrides: payload.replaceExisting ? [] : prev.overrides,
        extraClasses: payload.replaceExisting ? [] : prev.extraClasses,
      };
    });
    setActiveTab('dashboard');
  };

  const handleApplyScannedCalendar = (payload: {
    semesterName?: string;
    startDate?: string;
    endDate?: string;
    holidays: Holiday[];
    specialWorkingDays: SpecialWorkingDay[];
    replaceExisting: boolean;
  }) => {
    setState((prev) => ({
      ...prev,
      isDemo: false,
      config: {
        ...prev.config,
        name: payload.semesterName || prev.config.name,
        startDate: payload.startDate || prev.config.startDate,
        endDate: payload.endDate || prev.config.endDate,
        targetPercentage: MANDATORY_ATTENDANCE_PERCENTAGE,
      },
      holidays: payload.replaceExisting
        ? payload.holidays
        : [...prev.holidays, ...payload.holidays],
      specialWorkingDays: payload.replaceExisting
        ? payload.specialWorkingDays
        : [...(prev.specialWorkingDays || []), ...payload.specialWorkingDays],
    }));
  };

  const handleAddCourse = (course: Omit<Course, 'id'>) => {
    setState((prev) => ({
      ...prev,
      isDemo: false,
      courses: [
        ...prev.courses,
        { ...course, id: `course-${Date.now()}` },
      ],
    }));
  };

  const handleUpdateCourse = (course: Course) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.id === course.id ? course : c)),
    }));
  };

  const handleDeleteCourse = (courseId: string) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.filter((c) => c.id !== courseId),
      slots: prev.slots.filter((s) => s.courseId !== courseId),
      overrides: prev.overrides.filter((o) => o.courseId !== courseId),
      extraClasses: prev.extraClasses.filter((e) => e.courseId !== courseId),
    }));
  };

  const handleAddSlot = (slot: Omit<TimetableSlot, 'id'>) => {
    setState((prev) => {
      const workingDays = prev.config.workingDays.includes(slot.dayOfWeek)
        ? prev.config.workingDays
        : [...prev.config.workingDays, slot.dayOfWeek].sort();
      return {
        ...prev,
        config: { ...prev.config, workingDays },
        slots: [...prev.slots, { ...slot, id: `slot-${Date.now()}` }],
      };
    });
  };

  const handleUpdateSlot = (slot: TimetableSlot) => {
    setState((prev) => {
      const workingDays = prev.config.workingDays.includes(slot.dayOfWeek)
        ? prev.config.workingDays
        : [...prev.config.workingDays, slot.dayOfWeek].sort();
      return {
        ...prev,
        config: { ...prev.config, workingDays },
        slots: prev.slots.map((s) => (s.id === slot.id ? slot : s)),
      };
    });
  };

  const handleDeleteSlot = (slotId: string) => {
    setState((prev) => ({
      ...prev,
      slots: prev.slots.filter((s) => s.id !== slotId),
      overrides: prev.overrides.filter((o) => o.slotId !== slotId),
    }));
  };

  const handleSaveBaseline = (
    course: Course,
    attended: number,
    held: number,
    asOfDate: string
  ) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) =>
        c.id === course.id
          ? { ...c, baseline: { attended, held, asOfDate } }
          : c
      ),
      // Remove any overrides on or before asOfDate for this course so the baseline stays exact
      overrides: prev.overrides.filter(
        (o) => !(o.courseId === course.id && o.date <= asOfDate)
      ),
    }));
  };

  const handleClearBaseline = (course: Course) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => {
        if (c.id !== course.id) return c;
        const copy = { ...c };
        delete copy.baseline;
        return copy;
      }),
    }));
  };

  const handleFreshStart = () => {
    setState((prev) => ({
      ...createEmptyState(),
      monetize: prev.monetize,
    }));
    setSelectedDate(todayStr);
    setActiveTab('dashboard');
  };

  const handleLoadDemo = () => {
    setState(createSampleEngineeringState());
    setSelectedDate(todayStr);
    setActiveTab('dashboard');
  };

  const navItems: Array<{
    id: BunkNavTab;
    label: string;
    mobileLabel: string;
    icon: typeof BarChart3;
  }> = [
    { id: 'dashboard', label: 'Dashboard', mobileLabel: 'Dashboard', icon: BarChart3 },
    { id: 'scan', label: 'Scan Photo', mobileLabel: 'Scan', icon: Camera },
    { id: 'calendar', label: 'Calendar & Logs', mobileLabel: 'Calendar', icon: CalendarDays },
    { id: 'whatif', label: 'What-If Bunk', mobileLabel: 'What-If', icon: Wand2 },
    { id: 'timetable', label: 'Timetable & Courses', mobileLabel: 'Courses', icon: BookOpen },
    ...(isOwner
      ? [{ id: 'monetize' as BunkNavTab, label: 'Monetize & Ads', mobileLabel: 'Monetize', icon: Coins }]
      : []),
  ];

  const renderSidebarContent = (onSelect?: () => void) => (
    <div className="flex flex-col h-full justify-between p-4">
      <div className="space-y-6">
        {/* Brand Block */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('dashboard');
            onSelect?.();
          }}
          className="w-full flex items-center gap-3 px-1 text-left"
        >
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-rose-500 via-fuchsia-500 to-amber-400 flex items-center justify-center text-white font-bold text-xs shadow-lg shadow-rose-500/20 shrink-0">
            {state.config.targetPercentage}%
          </div>
          <div className="min-w-0">
            <div className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              BunkWise
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Smart Bunk &amp; Attendance
            </div>
          </div>
        </button>

        {/* Nav Links */}
        <nav className="space-y-1" aria-label="Sidebar Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  onSelect?.();
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13px] font-medium transition-all text-left min-h-[42px] ${
                  isActive
                    ? 'bg-slate-100 dark:bg-gradient-to-r dark:from-[#262F48] dark:to-[#1C2338] text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700/70 shadow-sm font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-white/5 border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-indigo-500 dark:text-sky-400' : ''
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Account + CTA + Theme & Settings */}
      <div className="space-y-3 pt-4 border-t border-slate-200/80 dark:border-slate-800/80">
        {user ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#13192C] px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Cloud
                className={`w-3.5 h-3.5 shrink-0 ${
                  cloudSyncStatus === 'error'
                    ? 'text-rose-400'
                    : cloudSyncStatus === 'syncing'
                      ? 'text-amber-400'
                      : 'text-emerald-400'
                }`}
              />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                  {user.displayName || user.email}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {cloudSyncStatus === 'syncing'
                    ? 'Saving to cloud...'
                    : cloudSyncStatus === 'error'
                      ? 'Sync paused'
                      : 'Cloud synced'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOutGoogle}
              title="Sign out"
              aria-label="Sign out"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => {
              void handleSignInGoogle();
              onSelect?.();
            }}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl border border-indigo-500/35 bg-indigo-500/10 text-indigo-700 dark:text-indigo-200 text-xs font-semibold hover:bg-indigo-500/20 disabled:opacity-60 min-h-[38px]"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>{isSigningIn ? 'Signing in...' : 'Sign in to Sync Data'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setIsShareOpen(true);
            onSelect?.();
          }}
          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-gradient-to-r from-pink-500 via-rose-500 to-amber-400 text-white text-xs font-semibold hover:opacity-95 shadow-md shadow-pink-500/20 min-h-[40px]"
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>Share With Friends</span>
        </button>

        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() =>
              setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
            }
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
          >
            {theme === 'dark' ? (
              <Moon className="w-3.5 h-3.5" />
            ) : (
              <Sun className="w-3.5 h-3.5" />
            )}
            <span>Theme</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsSettingsOpen(true);
              onSelect?.();
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/5"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Settings</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#0B0F1A] text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Fixed Left Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col fixed inset-y-0 left-0 z-30 bg-white dark:bg-[#0D1221] border-r border-slate-200 dark:border-slate-800/80">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Sidebar */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-68 max-w-[80vw] bg-white dark:bg-[#0D1221] border-r border-slate-200 dark:border-slate-800 z-10 flex flex-col">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="absolute top-3 right-3 p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
            {renderSidebarContent(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-20 lg:pb-10">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-20 h-14 px-4 md:px-6 border-b border-slate-200/80 dark:border-slate-800/70 bg-slate-50/90 dark:bg-[#0B0F1A]/90 backdrop-blur-md flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161C2E] text-slate-700 dark:text-slate-200"
            >
              <Menu className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="rounded-full bg-white dark:bg-[#161C2E] border border-slate-200 dark:border-slate-800 px-3 py-1.5 flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-slate-300 dark:hover:border-slate-700 min-w-0"
            >
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  semesterSummary.coursesBelowTarget === 0
                    ? 'bg-emerald-400'
                    : 'bg-amber-400'
                }`}
              />
              <span className="truncate">{state.config.name}</span>
            </button>

            {state.isDemo && (
              <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-500/35 text-cyan-700 dark:text-cyan-300 text-[10px] font-bold tracking-wider uppercase shrink-0">
                DEMO
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!user ? (
              <button
                type="button"
                disabled={isSigningIn}
                onClick={handleSignInGoogle}
                className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-indigo-500 disabled:opacity-60 transition-colors"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{isSigningIn ? 'Signing in...' : 'Sign In'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsSettingsOpen(true)}
                title={`Signed in as ${user.email}`}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
              >
                <Cloud className="w-3.5 h-3.5" />
                <span>
                  {cloudSyncStatus === 'syncing' ? 'Syncing' : 'Synced'}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleFreshStart}
              className="inline-flex items-center gap-1.5 rounded-full bg-white dark:bg-[#161C2E] border border-slate-200 dark:border-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#1F2740] transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span className="hidden sm:inline">Fresh Start</span>
            </button>

            <button
              type="button"
              onClick={() => setIsShareOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-pink-500 via-rose-500 to-amber-400 text-white px-3.5 py-1.5 text-xs font-semibold hover:opacity-95 shadow-sm shadow-pink-500/20"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
              }
              aria-label="Toggle color theme"
              className="w-8 h-8 rounded-full bg-white dark:bg-[#161C2E] border border-slate-200 dark:border-slate-800 flex items-center justify-center text-slate-600 dark:text-amber-300 hover:bg-slate-100 dark:hover:bg-[#1F2740]"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </header>

        {/* Active View Area */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-6 pt-5">
          {authNotice && (
            <div className="mb-4 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-amber-800 dark:text-amber-200">
              <span>{authNotice}</span>
              <button
                type="button"
                onClick={() => setAuthNotice(null)}
                className="font-semibold hover:underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <TodayView
              state={state}
              todayStr={todayStr}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
              courseStats={courseStats}
              semesterSummary={semesterSummary}
              onSetClassStatus={handleSetClassStatus}
              onCancelAllDay={handleCancelAllDay}
              onOpenReschedule={(inst) => setRescheduleTarget(inst)}
              onOpenAddExtra={() => setIsAddExtraOpen(true)}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onOpenScanner={() => setIsScannerOpen(true)}
              onOpenBaseline={(cs) => setBaselineTarget(cs)}
              onRemoveHoliday={(id) =>
                setState((prev) => ({
                  ...prev,
                  holidays: prev.holidays.filter((h) => h.id !== id),
                }))
              }
              onLoadDemo={handleLoadDemo}
              onNavigateTab={setActiveTab}
              isOwner={isOwner}
            />
          )}

          {activeTab === 'scan' && (
            <ScanHubView
              onOpenTimetableScanner={() => setIsScannerOpen(true)}
              onOpenCalendarScanner={() => setIsCalendarScannerOpen(true)}
              courseCount={state.courses.length}
              holidayCount={state.holidays.length}
            />
          )}

          {activeTab === 'calendar' && (
            <PlannerView
              state={state}
              courseStats={courseStats}
              semesterSummary={semesterSummary}
              todayStr={todayStr}
              theme={theme}
              onToggleTheme={() =>
                setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
              }
              onUpdateConfig={(config: SemesterConfig) =>
                setState((prev) => ({
                  ...prev,
                  config: {
                    ...config,
                    targetPercentage: MANDATORY_ATTENDANCE_PERCENTAGE,
                  },
                }))
              }
              onAddHoliday={(hol: Omit<Holiday, 'id'>) =>
                setState((prev) => ({
                  ...prev,
                  holidays: [
                    ...prev.holidays,
                    { ...hol, id: `hol-${Date.now()}` },
                  ],
                }))
              }
              onRemoveHoliday={(id) =>
                setState((prev) => ({
                  ...prev,
                  holidays: prev.holidays.filter((h) => h.id !== id),
                }))
              }
              onAddSpecialWorkingDay={(day: Omit<SpecialWorkingDay, 'id'>) =>
                setState((prev) => ({
                  ...prev,
                  specialWorkingDays: [
                    ...(prev.specialWorkingDays || []),
                    { ...day, id: `sp-${Date.now()}` },
                  ],
                }))
              }
              onRemoveSpecialWorkingDay={(id) =>
                setState((prev) => ({
                  ...prev,
                  specialWorkingDays: (prev.specialWorkingDays || []).filter(
                    (d) => d.id !== id
                  ),
                }))
              }
              onOpenCalendarScanner={() => setIsCalendarScannerOpen(true)}
              onJumpToDate={(dateStr) => {
                setSelectedDate(dateStr);
                setActiveTab('dashboard');
              }}
              onRemoveOverride={(id) =>
                setState((prev) => ({
                  ...prev,
                  overrides: prev.overrides.filter((o) => o.id !== id),
                }))
              }
              onRemoveExtra={(id) =>
                setState((prev) => ({
                  ...prev,
                  extraClasses: prev.extraClasses.filter((e) => e.id !== id),
                }))
              }
              onImportState={(newState) => setState(normalizeAppState(newState))}
              onResetState={handleFreshStart}
            />
          )}

          {activeTab === 'whatif' && (
            <WhatIfView
              state={state}
              courseStats={courseStats}
              todayStr={todayStr}
              onOpenScanner={() => setIsScannerOpen(true)}
            />
          )}

          {activeTab === 'timetable' && (
            <TimetableAndCoursesView
              state={state}
              courseStats={courseStats}
              onOpenScanner={() => setIsScannerOpen(true)}
              onAddCourse={handleAddCourse}
              onUpdateCourse={handleUpdateCourse}
              onDeleteCourse={handleDeleteCourse}
              onAddSlot={handleAddSlot}
              onUpdateSlot={handleUpdateSlot}
              onDeleteSlot={handleDeleteSlot}
              onOpenBaseline={(cs) => setBaselineTarget(cs)}
            />
          )}

          {activeTab === 'monetize' && isOwner && (
            <MonetizeView
              monetize={state.monetize || DEFAULT_MONETIZE_CONFIG}
              onSaveMonetize={(next: MonetizeConfig) => {
                skipNextCloudSaveRef.current = true;
                setState((prev) => ({ ...prev, monetize: next }));
                if (user) {
                  void saveGlobalMonetizeConfig(user, next);
                }
              }}
            />
          )}

          {/* Public Footer (Required for AdSense & user transparency) */}
          <footer className="mt-10 pt-5 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span>BunkWise · 85% Smart Attendance Tracker</span>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setLegalDocTab('about')}
                className="hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              >
                About
              </button>
              <button
                type="button"
                onClick={() => setLegalDocTab('privacy')}
                className="hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              >
                Privacy Policy
              </button>
              <button
                type="button"
                onClick={() => setLegalDocTab('terms')}
                className="hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              >
                Terms
              </button>
              <button
                type="button"
                onClick={() => setLegalDocTab('contact')}
                className="hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
              >
                Contact
              </button>
            </div>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0D1221]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          {navItems.slice(0, 5).map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex flex-col items-center justify-center min-h-[44px] transition-colors ${
                  isActive
                    ? 'text-pink-500 dark:text-sky-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.4 : 1.8} />
                <span className="text-[10px] font-medium tracking-tight mt-0.5">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modals */}
      <TimetableScannerModal
        key={isScannerOpen ? 'tt-open' : 'tt-closed'}
        isOpen={isScannerOpen}
        onClose={() => setIsScannerOpen(false)}
        config={state.config}
        onApplyTimetable={handleApplyScannedTimetable}
      />

      <CalendarScannerModal
        key={isCalendarScannerOpen ? 'cal-open' : 'cal-closed'}
        isOpen={isCalendarScannerOpen}
        onClose={() => setIsCalendarScannerOpen(false)}
        config={state.config}
        onApplyCalendar={handleApplyScannedCalendar}
      />

      <RescheduleModal
        key={rescheduleTarget?.instanceId || 'none'}
        instance={rescheduleTarget}
        courses={state.courses}
        onClose={() => setRescheduleTarget(null)}
        onMarkOD={handleMarkOD}
        onCancelClass={handleCancelClass}
        onRescheduleClass={handleRescheduleClass}
        onRestoreAutoPresent={handleRestoreAutoPresent}
      />

      <AddExtraClassModal
        key={isAddExtraOpen ? `extra-${selectedDate}` : 'extra-closed'}
        isOpen={isAddExtraOpen}
        defaultDate={selectedDate}
        courses={state.courses}
        onClose={() => setIsAddExtraOpen(false)}
        onAddExtraClass={handleAddExtraClass}
      />

      <SyncBaselineModal
        key={baselineTarget ? `base-${baselineTarget.course.id}` : 'base-closed'}
        courseStats={baselineTarget}
        todayStr={todayStr}
        onClose={() => setBaselineTarget(null)}
        onSaveBaseline={handleSaveBaseline}
        onClearBaseline={handleClearBaseline}
      />

      <ShareModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        semesterName={state.config.name}
        semesterSummary={semesterSummary}
        courseStats={courseStats}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        state={state}
        courseStats={courseStats}
        semesterSummary={semesterSummary}
        todayStr={todayStr}
        theme={theme}
        onToggleTheme={() =>
          setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
        }
        onUpdateConfig={(config: SemesterConfig) =>
          setState((prev) => ({
            ...prev,
            config: {
              ...config,
              targetPercentage: MANDATORY_ATTENDANCE_PERCENTAGE,
            },
          }))
        }
        onImportState={(newState) => setState(normalizeAppState(newState))}
        onResetState={handleFreshStart}
        onLoadDemo={handleLoadDemo}
        user={user}
        cloudSyncStatus={cloudSyncStatus}
        isSigningIn={isSigningIn}
        onSignInGoogle={handleSignInGoogle}
        onSignOutGoogle={handleSignOutGoogle}
      />

      <LegalDocsModal
        activeDoc={legalDocTab}
        onSelectDoc={(tab) => setLegalDocTab(tab)}
        onClose={() => {
          setLegalDocTab(null);
          if (
            ['/privacy', '/privacy-policy', '/terms', '/terms-of-use', '/about', '/contact'].includes(
              window.location.pathname.toLowerCase()
            )
          ) {
            window.history.replaceState({}, '', '/');
          }
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
