import React, { useState } from 'react';
import { BookOpen, Calendar } from 'lucide-react';
import { AppState, Course, CourseStats, TimetableSlot } from '../types/attendance';
import { TimetableView } from './TimetableView';
import { CoursesView } from './CoursesView';

interface TimetableAndCoursesViewProps {
  state: AppState;
  courseStats: CourseStats[];
  onOpenScanner: () => void;
  onAddCourse: (course: Omit<Course, 'id'>) => void;
  onUpdateCourse: (course: Course) => void;
  onDeleteCourse: (courseId: string) => void;
  onAddSlot: (slot: Omit<TimetableSlot, 'id'>) => void;
  onUpdateSlot: (slot: TimetableSlot) => void;
  onDeleteSlot: (slotId: string) => void;
  onOpenBaseline: (courseStats: CourseStats) => void;
}

export const TimetableAndCoursesView: React.FC<
  TimetableAndCoursesViewProps
> = ({
  state,
  courseStats,
  onOpenScanner,
  onAddCourse,
  onUpdateCourse,
  onDeleteCourse,
  onAddSlot,
  onUpdateSlot,
  onDeleteSlot,
  onOpenBaseline,
}) => {
  const [subTab, setSubTab] = useState<'timetable' | 'courses'>('timetable');

  return (
    <div className="space-y-5">
      <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white dark:bg-[#131826] border border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setSubTab('timetable')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors min-h-[38px] ${
            subTab === 'timetable'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Weekly Timetable ({state.slots.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('courses')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors min-h-[38px] ${
            subTab === 'courses'
              ? 'bg-indigo-600 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>Courses &amp; ERP Baselines ({courseStats.length})</span>
        </button>
      </div>

      {subTab === 'timetable' ? (
        <TimetableView
          state={state}
          onOpenScanner={onOpenScanner}
          onAddSlot={onAddSlot}
          onUpdateSlot={onUpdateSlot}
          onDeleteSlot={onDeleteSlot}
        />
      ) : (
        <CoursesView
          courseStats={courseStats}
          targetPercentage={state.config.targetPercentage}
          onOpenScanner={onOpenScanner}
          onAddCourse={onAddCourse}
          onUpdateCourse={onUpdateCourse}
          onDeleteCourse={onDeleteCourse}
          onOpenBaseline={onOpenBaseline}
        />
      )}
    </div>
  );
};
