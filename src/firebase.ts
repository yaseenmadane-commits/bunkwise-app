import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { DEFAULT_MONETIZE_CONFIG, MANDATORY_ATTENDANCE_PERCENTAGE } from './data/sampleSemester';
import { AppState, MonetizeConfig } from './types/attendance';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const OWNER_ADMIN_EMAIL = 'yaseenmadane@gmail.com';

export function isOwnerUser(user: User | null | undefined): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === OWNER_ADMIN_EMAIL
  );
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function signInWithGoogle(): Promise<User> {
  const credential = await signInWithPopup(auth, googleProvider);
  return credential.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

function clampString(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.slice(0, maxLen);
}

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

export async function ensureUserProfile(user: User): Promise<void> {
  if (!user.uid || !user.email) return;
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = clampString(
    user.displayName || user.email.split('@')[0] || 'Student',
    120,
    'Student'
  );
  const email = clampString(user.email, 200);
  const photoURL = user.photoURL ? clampString(user.photoURL, 500) : '';

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await setDoc(ref, payload);
    } else {
      const payload: Record<string, unknown> = {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      };
      if (photoURL) payload.photoURL = photoURL;
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface CloudSemesterLoadResult {
  exists: boolean;
  state: Partial<AppState> | null;
}

export async function loadCloudSemester(
  user: User
): Promise<CloudSemesterLoadResult> {
  const path = `users/${user.uid}/semesters/primary`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid, 'semesters', 'primary'));
    if (!snap.exists()) {
      return { exists: false, state: null };
    }
    const raw = snap.data();
    return {
      exists: true,
      state: {
        config: raw.config,
        courses: Array.isArray(raw.courses) ? raw.courses : [],
        slots: Array.isArray(raw.slots) ? raw.slots : [],
        overrides: Array.isArray(raw.overrides) ? raw.overrides : [],
        extraClasses: Array.isArray(raw.extraClasses) ? raw.extraClasses : [],
        holidays: Array.isArray(raw.holidays) ? raw.holidays : [],
        specialWorkingDays: Array.isArray(raw.specialWorkingDays)
          ? raw.specialWorkingDays
          : [],
        isDemo: typeof raw.isDemo === 'boolean' ? raw.isDemo : false,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

function buildSanitizedSemesterPayload(state: AppState, ownerId: string) {
  const today = new Date().toISOString().slice(0, 10);
  const startDate = isValidIsoDate(state.config.startDate)
    ? state.config.startDate
    : today;
  const endDateRaw = isValidIsoDate(state.config.endDate)
    ? state.config.endDate
    : startDate;
  const endDate = endDateRaw >= startDate ? endDateRaw : startDate;

  const workingDays = Array.isArray(state.config.workingDays)
    ? Array.from(
        new Set(
          state.config.workingDays
            .map((d) => Math.round(Number(d)))
            .filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
        )
      ).slice(0, 7)
    : [];

  const ensureIds = <T extends { id?: string }>(arr: T[], prefix: string, maxItems: number): T[] =>
    arr.slice(0, maxItems).map((item, idx) => ({
      ...stripUndefinedDeep(item),
      id: clampString(item.id || `${prefix}-${idx}`, 128, `${prefix}-${idx}`),
    }));

  return {
    ownerId,
    config: {
      name: clampString(state.config.name || 'My Semester', 120, 'My Semester') || 'My Semester',
      startDate,
      endDate,
      targetPercentage: MANDATORY_ATTENDANCE_PERCENTAGE,
      workingDays: workingDays.length > 0 ? workingDays : [1, 2, 3, 4, 5],
    },
    courses: ensureIds(state.courses || [], 'course', 40),
    slots: ensureIds(state.slots || [], 'slot', 150),
    overrides: ensureIds(state.overrides || [], 'ov', 500),
    extraClasses: ensureIds(state.extraClasses || [], 'ex', 150),
    holidays: ensureIds(state.holidays || [], 'hol', 100),
    specialWorkingDays: ensureIds(state.specialWorkingDays || [], 'sp', 80),
    isDemo: Boolean(state.isDemo),
  };
}

export async function saveCloudSemester(
  user: User,
  state: AppState,
  docKnownToExist: boolean
): Promise<boolean> {
  const path = `users/${user.uid}/semesters/primary`;
  const ref = doc(db, 'users', user.uid, 'semesters', 'primary');
  const sanitized = buildSanitizedSemesterPayload(state, user.uid);

  try {
    let exists = docKnownToExist;
    if (!exists) {
      const snap = await getDoc(ref);
      exists = snap.exists();
    }

    if (!exists) {
      await setDoc(ref, {
        ...sanitized,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        config: sanitized.config,
        courses: sanitized.courses,
        slots: sanitized.slots,
        overrides: sanitized.overrides,
        extraClasses: sanitized.extraClasses,
        holidays: sanitized.holidays,
        specialWorkingDays: sanitized.specialWorkingDays,
        isDemo: sanitized.isDemo,
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    handleFirestoreError(
      error,
      docKnownToExist ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function loadGlobalMonetizeConfig(): Promise<MonetizeConfig | null> {
  const path = 'appConfig/monetize';
  try {
    const snap = await getDoc(doc(db, 'appConfig', 'monetize'));
    if (!snap.exists()) return null;
    const raw = snap.data();
    return {
      ...DEFAULT_MONETIZE_CONFIG,
      showSponsoredBanner:
        typeof raw.showSponsoredBanner === 'boolean'
          ? raw.showSponsoredBanner
          : DEFAULT_MONETIZE_CONFIG.showSponsoredBanner,
      sponsorTitle:
        typeof raw.sponsorTitle === 'string'
          ? raw.sponsorTitle
          : DEFAULT_MONETIZE_CONFIG.sponsorTitle,
      sponsorCta:
        typeof raw.sponsorCta === 'string'
          ? raw.sponsorCta
          : DEFAULT_MONETIZE_CONFIG.sponsorCta,
      sponsorUrl:
        typeof raw.sponsorUrl === 'string'
          ? raw.sponsorUrl
          : DEFAULT_MONETIZE_CONFIG.sponsorUrl,
      sponsorTag:
        typeof raw.sponsorTag === 'string'
          ? raw.sponsorTag
          : DEFAULT_MONETIZE_CONFIG.sponsorTag,
      affiliateEnabled:
        typeof raw.affiliateEnabled === 'boolean'
          ? raw.affiliateEnabled
          : DEFAULT_MONETIZE_CONFIG.affiliateEnabled,
      upiHandle: typeof raw.upiHandle === 'string' ? raw.upiHandle : '',
      proPdfWatermark: Boolean(raw.proPdfWatermark),
      adMode:
        raw.adMode === 'sponsor' ||
        raw.adMode === 'adsense' ||
        raw.adMode === 'both' ||
        raw.adMode === 'off'
          ? raw.adMode
          : DEFAULT_MONETIZE_CONFIG.adMode,
      adsenseClientId:
        typeof raw.adsenseClientId === 'string' ? raw.adsenseClientId : '',
      adsenseSlotId:
        typeof raw.adsenseSlotId === 'string' ? raw.adsenseSlotId : '',
    };
  } catch (error) {
    // Public read may fail silently before rules settle or offline; ignore non-fatal startup read
    console.warn('Could not fetch global sponsor banner config:', error);
    return null;
  }
}

function sanitizeAdSenseClientId(val: unknown): string {
  const s = clampString(val, 40);
  if (!s) return '';
  const normalized = s.startsWith('ca-pub-') ? s : s.startsWith('pub-') ? `ca-${s}` : s;
  return /^ca-pub-\d{10,24}$/.test(normalized) ? normalized : '';
}

function sanitizeAdSenseSlotId(val: unknown): string {
  const s = clampString(val, 32).replace(/\D/g, '');
  return /^\d{1,24}$/.test(s) ? s : '';
}

export async function saveGlobalMonetizeConfig(
  user: User,
  monetize: MonetizeConfig
): Promise<void> {
  if (!isOwnerUser(user)) return;
  const path = 'appConfig/monetize';
  const ref = doc(db, 'appConfig', 'monetize');
  const adMode =
    monetize.adMode === 'sponsor' ||
    monetize.adMode === 'adsense' ||
    monetize.adMode === 'both' ||
    monetize.adMode === 'off'
      ? monetize.adMode
      : 'sponsor';

  const payload = {
    showSponsoredBanner: Boolean(monetize.showSponsoredBanner),
    sponsorTitle: clampString(monetize.sponsorTitle, 160),
    sponsorCta: clampString(monetize.sponsorCta, 40),
    sponsorUrl: clampString(monetize.sponsorUrl, 400),
    sponsorTag: clampString(monetize.sponsorTag, 32),
    affiliateEnabled: Boolean(monetize.affiliateEnabled),
    upiHandle: clampString(monetize.upiHandle, 120),
    proPdfWatermark: Boolean(monetize.proPdfWatermark),
    adMode,
    adsenseClientId: sanitizeAdSenseClientId(monetize.adsenseClientId),
    adsenseSlotId: sanitizeAdSenseSlotId(monetize.adsenseSlotId),
    updatedBy: user.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
