import React, { useMemo, useState } from 'react';
import { Camera, Edit3, Plus, Trash2, X } from 'lucide-react';
import { AppState, ClassType, TimetableSlot } from '../types/attendance';
import { DAY_FULL_NAMES } from '../utils/attendanceEngine';

interface TimetableViewProps {
  state: AppState;
  onOpenScanner: () => void;
  onAddSlot: (slot: Omit<TimetableSlot, 'id'>) => void;
  onUpdateSlot: (slot: TimetableSlot) => void;
  onDeleteSlot: (slotId: string) => void;
}

export const TimetableView: React.FC<TimetableViewProps> = ({
  state,
  onOpenScanner,
  onAddSlot,
  onUpdateSlot,
  onDeleteSlot,
}) => {
  const [showAddSlot, setShowAddSlot] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [courseId, setCourseId] = useState(state.courses[0]?.id || '');
  const [dayOfWeek, setDayOfWeek] = useState(1);
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [room, setRoom] = useState('');
  const [type, setType] = useState<ClassType>('Lecture');

  const courseMap = useMemo(
    () => new Map(state.courses.map((c) => [c.id, c])),
    [state.courses]
  );

  const daysToDisplay = useMemo(() => {
    const base = [1, 2, 3, 4, 5];
    if (
      state.config.workingDays.includes(6) ||
      state.slots.some((s) => s.dayOfWeek === 6)
    ) {
      base.push(6);
    }
    if (
      state.config.workingDays.includes(0) ||
      state.slots.some((s) => s.dayOfWeek === 0)
    ) {
      base.push(0);
    }
    return base;
  }, [state.config.workingDays, state.slots]);

  const openCreateModal = () => {
    setEditingSlotId(null);
    setCourseId(state.courses[0]?.id || '');
    setDayOfWeek(1);
    setStartTime('09:00');
    setEndTime('10:00');
    setRoom('');
    setType('Lecture');
    setShowAddSlot(true);
  };

  const openEditModal = (slot: TimetableSlot) => {
    setEditingSlotId(slot.id);
    setCourseId(slot.courseId);
    setDayOfWeek(slot.dayOfWeek);
    setStartTime(slot.startTime);
    setEndTime(slot.endTime);
    setRoom(slot.room || '');
    setType(slot.type);
    setShowAddSlot(true);
  };

  const handleSubmitSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedCourseId = courseId || state.courses[0]?.id;
    if (!resolvedCourseId) return;
    if (editingSlotId) {
      onUpdateSlot({
        id: editingSlotId,
        courseId: resolvedCourseId,
        dayOfWeek,
        startTime,
        endTime,
        room: room.trim() || undefined,
        type,
      });
    } else {
      onAddSlot({
        courseId: resolvedCourseId,
        dayOfWeek,
        startTime,
        endTime,
        room: room.trim() || undefined,
        type,
      });
    }
    setShowAddSlot(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Weekly Timetable
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Recurring schedule from {state.config.startDate} to{' '}
            {state.config.endDate}.
          </p>
        </div>

        {state.courses.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500 transition-colors min-h-[44px] whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              <span>Scan Photo</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Slot</span>
            </button>
          </div>
        )}
      </div>

      {state.courses.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] p-10 text-center space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Scan your college timetable photo first. You can edit or add slots after scanning.
          </p>
          <div className="flex justify-center">
            <button
              type="button"
              onClick={onOpenScanner}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-500 min-h-[44px]"
            >
              <Camera className="w-4 h-4" />
              <span>Scan Timetable Photo</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {daysToDisplay.map((dow) => {
            const daySlots = state.slots
              .filter((s) => s.dayOfWeek === dow)
              .sort((a, b) => a.startTime.localeCompare(b.startTime));

            return (
              <section
                key={dow}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#13161D] overflow-hidden flex flex-col"
              >
                <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {DAY_FULL_NAMES[dow]}
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {daySlots.length} {daySlots.length === 1 ? 'class' : 'classes'}
                  </span>
                </div>

                {daySlots.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 dark:text-slate-500">
                    No recurring classes
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {daySlots.map((slot) => {
                      const course = courseMap.get(slot.courseId);
                      if (!course) return null;
                      return (
                        <div
                          key={slot.id}
                          className="px-4 py-3 flex items-center justify-between gap-2.5"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className="w-2 h-2 rounded-sm mt-1.5 shrink-0"
                              style={{ backgroundColor: course.color }}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                                <span>
                                  {slot.startTime}–{slot.endTime}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{slot.type}</span>
                                {(slot.room || course.room) && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{slot.room || course.room}</span>
                                  </>
                                )}
                              </div>
                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {course.code} · {course.name}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => openEditModal(slot)}
                              aria-label={`Edit ${course.code} slot`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSlot(slot.id)}
                              aria-label={`Remove ${course.code} slot`}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {showAddSlot && (
        <div
          className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm md:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingSlotId ? 'Edit Weekly Slot' : 'Add Weekly Slot'}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddSlot(false)}
                aria-label="Close modal"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitSlot} className="p-5 space-y-3.5">
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Course
                </span>
                <select
                  value={courseId}
                  onChange={(e) => setCourseId(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                >
                  {state.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Day of Week
                  </span>
                  <select
                    value={dayOfWeek}
                    onChange={(e) => setDayOfWeek(Number(e.target.value))}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                      <option key={d} value={d}>
                        {DAY_FULL_NAMES[d]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Type
                  </span>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as ClassType)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                  >
                    <option value="Lecture">Lecture</option>
                    <option value="Lab">Lab</option>
                    <option value="Tutorial">Tutorial</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Start
                  </span>
                  <input
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    required
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    End
                  </span>
                  <input
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    required
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Room (optional)
                </span>
                <input
                  type="text"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="LH-204"
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSlot(false)}
                  className="px-4 py-2 text-sm font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 min-h-[42px]"
                >
                  {editingSlotId ? 'Save Changes' : 'Add Slot'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
