import React, { useMemo, useState } from 'react';
import {
  Calculator,
  Camera,
  Edit3,
  Minus,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ClassType, Course, CourseStats } from '../types/attendance';
import { calculateSimulatedProjection } from '../utils/attendanceEngine';
import { COURSE_PALETTE } from '../data/sampleSemester';

interface CoursesViewProps {
  courseStats: CourseStats[];
  targetPercentage: number;
  onOpenScanner: () => void;
  onAddCourse: (course: Omit<Course, 'id'>) => void;
  onUpdateCourse: (course: Course) => void;
  onDeleteCourse: (courseId: string) => void;
  onOpenBaseline?: (courseStats: CourseStats) => void;
}

export const CoursesView: React.FC<CoursesViewProps> = ({
  courseStats,
  targetPercentage,
  onOpenScanner,
  onAddCourse,
  onUpdateCourse,
  onDeleteCourse,
  onOpenBaseline,
}) => {
  const [filter, setFilter] = useState<'all' | 'risk' | 'safe' | 'labs'>('all');
  const [search, setSearch] = useState('');
  const [simMap, setSimMap] = useState<
    Record<string, { attend: number; skip: number }>
  >({});
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [formCode, setFormCode] = useState('');
  const [formName, setFormName] = useState('');
  const [formType, setFormType] = useState<ClassType>('Lecture');
  const [formRoom, setFormRoom] = useState('');
  const [formInstructor, setFormInstructor] = useState('');
  const [formColor, setFormColor] = useState(COURSE_PALETTE[0]);

  const openCreate = () => {
    setEditingCourse(null);
    setFormCode('');
    setFormName('');
    setFormType('Lecture');
    setFormRoom('');
    setFormInstructor('');
    setFormColor(
      COURSE_PALETTE[courseStats.length % COURSE_PALETTE.length]
    );
    setShowCreateModal(true);
  };

  const openEdit = (course: Course) => {
    setEditingCourse(course);
    setFormCode(course.code);
    setFormName(course.name);
    setFormType(course.type);
    setFormRoom(course.room || '');
    setFormInstructor(course.instructor || '');
    setFormColor(course.color);
    setShowCreateModal(true);
  };

  const handleSaveCourse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim() || !formName.trim()) return;
    if (editingCourse) {
      onUpdateCourse({
        ...editingCourse,
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        type: formType,
        room: formRoom.trim() || undefined,
        instructor: formInstructor.trim() || undefined,
        color: formColor,
      });
    } else {
      onAddCourse({
        code: formCode.trim().toUpperCase(),
        name: formName.trim(),
        type: formType,
        room: formRoom.trim() || undefined,
        instructor: formInstructor.trim() || undefined,
        color: formColor,
        weightPerClass: formType === 'Lab' ? 2 : 1,
      });
    }
    setShowCreateModal(false);
  };

  const filtered = useMemo(() => {
    return courseStats.filter((s) => {
      if (filter === 'risk' && s.statusLabel === 'Safe') return false;
      if (filter === 'safe' && s.statusLabel !== 'Safe') return false;
      if (filter === 'labs' && s.course.type === 'Lecture') return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          s.course.code.toLowerCase().includes(q) ||
          s.course.name.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [courseStats, filter, search]);

  const adjustSim = (courseId: string, kind: 'attend' | 'skip', delta: number) => {
    setSimMap((prev) => {
      const curr = prev[courseId] || { attend: 0, skip: 0 };
      const nextVal = Math.max(0, curr[kind] + delta);
      return {
        ...prev,
        [courseId]: { ...curr, [kind]: nextVal },
      };
    });
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Courses & Bunk Simulator
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Exact semester totals and live percentage impact for every subject.
          </p>
        </div>

        {courseStats.length > 0 && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500 transition-colors min-h-[44px] whitespace-nowrap self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            <span>Add Course</span>
          </button>
        )}
      </div>

      {courseStats.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] p-10 text-center space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Scan your timetable photo or add your first course manually to begin tracking 85% attendance.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500 min-h-[44px]"
            >
              <Camera className="w-4 h-4" />
              <span>Scan Timetable Photo</span>
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[44px]"
            >
              <Plus className="w-4 h-4" />
              <span>Add Course Manually</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Filters + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 overflow-x-auto">
              {(
                [
                  ['all', 'All Courses'],
                  ['risk', 'At Risk'],
                  ['safe', 'Safe'],
                  ['labs', 'Labs & Tut'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap min-h-[36px] transition-colors ${
                    filter === key
                      ? 'bg-white dark:bg-[#1E2330] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter by code or subject..."
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] p-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No courses match your current filter.
              </p>
            </div>
          ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((s) => {
            const sim = simMap[s.course.id] || { attend: 0, skip: 0 };
            const isSimActive = sim.attend > 0 || sim.skip > 0;
            const simHeld = s.heldSoFar + sim.attend + sim.skip;
            const simAttended = s.attendedSoFar + sim.attend;
            const simMissed = s.absentSoFar + sim.skip;
            const simExceededSem = sim.attend + sim.skip > s.remainingClasses;
            const targetInt = Math.round(targetPercentage);

            const proj = calculateSimulatedProjection(
              s.heldSoFar,
              s.attendedSoFar,
              s.totalSemesterClasses,
              s.remainingClasses,
              targetPercentage,
              sim.attend,
              sim.skip
            );

            const displayPercent = proj.percent;
            const isShort = simHeld > 0 && 100 * simAttended < targetInt * simHeld;
            const isBorder =
              !isShort &&
              simHeld > 0 &&
              displayPercent < targetPercentage + 4;

            const pctTextClass = isShort
              ? 'text-rose-600 dark:text-rose-400'
              : isBorder
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-emerald-600 dark:text-emerald-400';

            const barClass = isShort
              ? 'bg-rose-500'
              : isBorder
                ? 'bg-amber-500'
                : 'bg-emerald-500';

            const simStatusLabel =
              simHeld === 0
                ? 'Safe'
                : isShort
                  ? 'Shortage'
                  : isBorder
                    ? 'Borderline'
                    : 'Safe';

            const verdictText =
              simHeld === 0
                ? `No classes held yet · Can miss ${proj.totalSemBunksLeft} across sem`
                : !isShort
                  ? `Can miss ${proj.bunkBudgetNow} right now · ${proj.totalSemBunksLeft} total skips left in sem`
                  : proj.isRecoverableInSem
                    ? `Attend next ${proj.classesNeededToRecover} straight to hit ${targetPercentage}%${
                        proj.totalSemBunksLeft > 0
                          ? ` · ${proj.totalSemBunksLeft} sem skips left`
                          : ' · 0 sem skips left'
                      }`
                    : `Shortfall: max ${proj.maxPossiblePercent.toFixed(1)}% even if all ${proj.simRemaining} left attended`;

            return (
              <article
                key={s.course.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  {/* Top Row: Clean Unboxed Metadata + Percentage */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span
                          className="w-2.5 h-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: s.course.color }}
                        />
                        <span className="font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {s.course.code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{s.course.type}</span>
                        {s.course.room && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{s.course.room}</span>
                          </>
                        )}
                      </div>
                      <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                        {s.course.name}
                      </h2>
                    </div>

                    <div className="text-right shrink-0">
                      <div
                        className={`font-mono text-2xl font-bold tabular-nums ${pctTextClass}`}
                      >
                        {displayPercent.toFixed(1)}%
                      </div>
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        {isSimActive
                          ? `${simStatusLabel} · was ${s.currentPercent.toFixed(1)}%`
                          : s.statusLabel}
                      </div>
                    </div>
                  </div>

                  {/* Percentage Progress Bar with Target Marker */}
                  <div className="space-y-1.5">
                    <div className="relative h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barClass} transition-all duration-300`}
                        style={{
                          width: `${Math.max(2, Math.min(100, displayPercent))}%`,
                        }}
                      />
                      <div
                        className="absolute top-0 bottom-0 w-0.5 bg-slate-900 dark:bg-white"
                        style={{ left: `${targetPercentage}%` }}
                        title={`${targetPercentage}% threshold`}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>
                        {simAttended}/{simHeld} held · {simMissed} missed
                      </span>
                      <span>
                        {proj.simTotal} total in sem ({proj.simRemaining} left)
                      </span>
                    </div>
                  </div>

                  {/* Clear Bunk Verdict + Exact Semester Requirement */}
                  <div className="space-y-1 pt-1">
                    <p
                      className={`text-xs font-semibold ${
                        isShort
                          ? 'text-rose-600 dark:text-rose-400'
                          : isBorder
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {verdictText}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      <span>
                        Must attend {proj.minClassesToAttendSem} of {proj.simRemaining} left
                      </span>
                      <span>
                        Max end-sem: {proj.maxPossiblePercent.toFixed(1)}%
                      </span>
                    </div>
                    {simExceededSem && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        Includes +{sim.attend + sim.skip - s.remainingClasses} hypothetical class(es) beyond the {s.remainingClasses} remaining in semester.
                      </p>
                    )}
                  </div>
                </div>

                {/* Inline What-If Simulator + Edit Actions */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <Calculator className="w-3.5 h-3.5" />
                      <span>What if:</span>
                    </span>

                    <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#0B0D11] p-0.5">
                      <button
                        type="button"
                        onClick={() => adjustSim(s.course.id, 'skip', -1)}
                        aria-label="Decrease simulated skips"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-1.5 font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
                        Skip +{sim.skip}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustSim(s.course.id, 'skip', 1)}
                        aria-label="Increase simulated skips"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#0B0D11] p-0.5">
                      <button
                        type="button"
                        onClick={() => adjustSim(s.course.id, 'attend', -1)}
                        aria-label="Decrease simulated attends"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-1.5 font-mono text-xs tabular-nums text-slate-800 dark:text-slate-200">
                        Attend +{sim.attend}
                      </span>
                      <button
                        type="button"
                        onClick={() => adjustSim(s.course.id, 'attend', 1)}
                        aria-label="Increase simulated attends"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-md text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {isSimActive && (
                      <button
                        type="button"
                        onClick={() =>
                          setSimMap((prev) => ({
                            ...prev,
                            [s.course.id]: { attend: 0, skip: 0 },
                          }))
                        }
                        className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline px-1 min-h-[36px]"
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    {confirmDeleteId === s.course.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteCourse(s.course.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-500 min-h-[36px]"
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[36px]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        {onOpenBaseline && (
                          <button
                            type="button"
                            onClick={() => onOpenBaseline(s)}
                            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 min-h-[36px]"
                          >
                            ERP Sync
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(s.course)}
                          aria-label={`Edit ${s.course.name}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(s.course.id)}
                          aria-label={`Delete ${s.course.name}`}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* Add / Edit Course Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm md:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingCourse ? 'Edit Course' : 'Add New Course'}
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close modal"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCourse} className="p-5 space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <label className="block col-span-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Code
                  </span>
                  <input
                    type="text"
                    required
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    placeholder="CS301"
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm font-mono uppercase text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block col-span-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Type
                  </span>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as ClassType)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="Lecture">Lecture</option>
                    <option value="Lab">Lab / Practical</option>
                    <option value="Tutorial">Tutorial</option>
                  </select>
                </label>
              </div>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Course Name
                </span>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Operating Systems"
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Room (optional)
                  </span>
                  <input
                    type="text"
                    value={formRoom}
                    onChange={(e) => setFormRoom(e.target.value)}
                    placeholder="LH-204"
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Professor (optional)
                  </span>
                  <input
                    type="text"
                    value={formInstructor}
                    onChange={(e) => setFormInstructor(e.target.value)}
                    placeholder="Dr. Nair"
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>
              <div>
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Accent Marker
                </span>
                <div className="mt-1.5 flex items-center gap-2">
                  {COURSE_PALETTE.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setFormColor(hex)}
                      aria-label={`Color ${hex}`}
                      className={`w-7 h-7 rounded-lg transition-transform ${
                        formColor === hex
                          ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-[#13161D] scale-110'
                          : ''
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-sm font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 min-h-[42px]"
                >
                  Save Course
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
