import React, { useState } from 'react';
import { CalendarClock, Repeat, Slash, Stethoscope, X } from 'lucide-react';
import {
  ClassType,
  Course,
  EffectiveClassInstance,
} from '../types/attendance';

interface RescheduleModalProps {
  instance: EffectiveClassInstance | null;
  courses: Course[];
  onClose: () => void;
  onMarkOD: (instance: EffectiveClassInstance, note: string) => void;
  onCancelClass: (instance: EffectiveClassInstance, note: string) => void;
  onRescheduleClass: (
    instance: EffectiveClassInstance,
    newDate: string,
    newStartTime: string,
    newEndTime: string,
    newCourseId: string,
    newRoom: string,
    reason: string
  ) => void;
  onRestoreAutoPresent: (instance: EffectiveClassInstance) => void;
}

export const RescheduleModal: React.FC<RescheduleModalProps> = ({
  instance,
  courses,
  onClose,
  onMarkOD,
  onCancelClass,
  onRescheduleClass,
  onRestoreAutoPresent,
}) => {
  const [mode, setMode] = useState<'reschedule' | 'cancel' | 'od'>('reschedule');
  const [newDate, setNewDate] = useState(instance?.date || '');
  const [newStartTime, setNewStartTime] = useState(
    instance?.startTime || '16:00'
  );
  const [newEndTime, setNewEndTime] = useState(instance?.endTime || '17:00');
  const [newCourseId, setNewCourseId] = useState(instance?.courseId || '');
  const [newRoom, setNewRoom] = useState(instance?.room || '');
  const [note, setNote] = useState(instance?.note || '');

  if (!instance) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'od') {
      onMarkOD(instance, note.trim() || 'On Duty / Medical Leave');
      onClose();
    } else if (mode === 'cancel') {
      onCancelClass(instance, note.trim() || 'Class cancelled');
      onClose();
    } else {
      onRescheduleClass(
        instance,
        newDate || instance.date,
        newStartTime,
        newEndTime,
        newCourseId || instance.courseId,
        newRoom,
        note.trim() || 'Rescheduled slot'
      );
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm md:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
              Adjust {instance.course.code} · {instance.course.name}
            </h3>
            <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
              {instance.date} · {instance.startTime}–{instance.endTime}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#0B0D11]">
            <button
              type="button"
              onClick={() => setMode('reschedule')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap ${
                mode === 'reschedule'
                  ? 'bg-white dark:bg-[#1C212C] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Reschedule</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('cancel')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap ${
                mode === 'cancel'
                  ? 'bg-white dark:bg-[#1C212C] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Slash className="w-3.5 h-3.5" />
              <span>Cancel Class</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('od')}
              className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap ${
                mode === 'od'
                  ? 'bg-white dark:bg-[#1C212C] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              <Stethoscope className="w-3.5 h-3.5" />
              <span>OD / Medical</span>
            </button>
          </div>

          {mode === 'reschedule' && (
            <div className="space-y-3">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Moves this session out of its original slot and creates the rescheduled class on the new date/time or swapped course.
              </p>
              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Course (change if swapped with another prof)
                </span>
                <select
                  value={newCourseId}
                  onChange={(e) => setNewCourseId(e.target.value)}
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                >
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} · {c.name} ({c.type})
                    </option>
                  ))}
                </select>
              </label>

              <div className="grid grid-cols-3 gap-2.5">
                <label className="block col-span-3 sm:col-span-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    New Date
                  </span>
                  <input
                    type="date"
                    value={newDate}
                    onChange={(e) => setNewDate(e.target.value)}
                    required
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block col-span-3 sm:col-span-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    Start
                  </span>
                  <input
                    type="time"
                    value={newStartTime}
                    onChange={(e) => setNewStartTime(e.target.value)}
                    required
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </label>
                <label className="block col-span-3 sm:col-span-1">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    End
                  </span>
                  <input
                    type="time"
                    value={newEndTime}
                    onChange={(e) => setNewEndTime(e.target.value)}
                    required
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-2.5 text-xs font-mono text-slate-900 dark:text-slate-100"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Room (optional)
                </span>
                <input
                  type="text"
                  value={newRoom}
                  onChange={(e) => setNewRoom(e.target.value)}
                  placeholder="e.g. LH-204"
                  className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
                />
              </label>
            </div>
          )}

          {mode === 'cancel' && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Cancelling removes this class from total conducted classes so your attendance percentage does not drop.
            </p>
          )}

          {mode === 'od' && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Marks this class as On Duty / Medical Leave. It counts as attended toward your percentage.
            </p>
          )}

          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Reason / Note (optional)
            </span>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={
                mode === 'cancel'
                  ? 'e.g. Professor away / Holiday'
                  : mode === 'od'
                    ? 'e.g. Hackathon OD / Medical certificate'
                    : 'e.g. Moved to Friday afternoon'
              }
              className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            {!instance.isAutoPresent && instance.kind === 'scheduled' ? (
              <button
                type="button"
                onClick={() => {
                  onRestoreAutoPresent(instance);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>Reset to Auto-Present</span>
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
              >
                Close
              </button>
              <button
                type="submit"
                className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 transition-colors min-h-[42px]"
              >
                {mode === 'cancel'
                  ? 'Confirm Cancel'
                  : mode === 'od'
                    ? 'Save OD / Medical'
                    : 'Save Reschedule'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AddExtraClassModalProps {
  isOpen: boolean;
  defaultDate: string;
  courses: Course[];
  onClose: () => void;
  onAddExtraClass: (payload: {
    date: string;
    courseId: string;
    startTime: string;
    endTime: string;
    room: string;
    type: ClassType;
    reason: string;
  }) => void;
}

export const AddExtraClassModal: React.FC<AddExtraClassModalProps> = ({
  isOpen,
  defaultDate,
  courses,
  onClose,
  onAddExtraClass,
}) => {
  const [date, setDate] = useState(defaultDate);
  const [courseId, setCourseId] = useState(courses[0]?.id || '');
  const [startTime, setStartTime] = useState('16:00');
  const [endTime, setEndTime] = useState('17:00');
  const [room, setRoom] = useState('');
  const [type, setType] = useState<ClassType>('Lecture');
  const [reason, setReason] = useState('Extra makeup lecture');

  if (!isOpen) return null;

  const selectedCourseId = courseId || courses[0]?.id || '';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    onAddExtraClass({
      date,
      courseId: selectedCourseId,
      startTime,
      endTime,
      room,
      type,
      reason,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/65 backdrop-blur-sm md:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-t-3xl md:rounded-2xl bg-white dark:bg-[#13161D] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            Add Extra / Makeup Class
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3.5">
          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Course
            </span>
            <select
              value={selectedCourseId}
              onChange={(e) => setCourseId(e.target.value)}
              className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Date
              </span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-xs font-mono text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Session Type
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
                Start Time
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
                End Time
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
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Room (optional)
              </span>
              <input
                type="text"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder="LH-102"
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Reason
              </span>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0D11] px-3 text-sm text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 min-h-[42px]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 min-h-[42px]"
            >
              Add Class
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
