import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AppState, CourseStats, SemesterSummary } from '../types/attendance';

export function generateAttendanceReportPDF(
  state: AppState,
  courseStats: CourseStats[],
  semesterSummary: SemesterSummary,
  todayStr: string
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const target = state.config.targetPercentage;

  // Header
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(0, 0, pageWidth, 30, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('COURSE-WISE ATTENDANCE REPORT', margin, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(203, 213, 225);
  doc.text(
    `${state.config.name}  |  Period: ${state.config.startDate} to ${state.config.endDate}`,
    margin,
    21
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(`Mandatory: ${target}% / course`, pageWidth - margin, 13, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`Report Date: ${todayStr}`, pageWidth - margin, 21, {
    align: 'right',
  });

  // Independent Course Compliance Summary Boxes
  const summaryTop = 37;
  const boxGap = 4;
  const boxWidth = (pageWidth - margin * 2 - boxGap * 3) / 4;
  const boxHeight = 19;

  const allSafe = semesterSummary.coursesBelowTarget === 0;
  const summaryCards = [
    {
      label: 'COURSES MEETING 85%',
      value: `${semesterSummary.coursesMeetingTarget} / ${semesterSummary.totalCourses}`,
      sub: allSafe ? 'All subjects compliant' : `${semesterSummary.coursesBelowTarget} subject(s) short`,
      accent: allSafe ? [5, 150, 105] : [220, 38, 38],
    },
    {
      label: 'MANDATORY CRITERIA',
      value: `${target}%`,
      sub: 'Independent per course',
      accent: [15, 23, 42],
    },
    {
      label: 'SEMESTER TIMELINE',
      value: `Week ${semesterSummary.currentWeek} / ${semesterSummary.totalWeeks}`,
      sub: `${semesterSummary.semesterProgressPercent}% elapsed`,
      accent: [15, 23, 42],
    },
    {
      label: 'EXCUSED & CANCELLED',
      value: `${semesterSummary.odSoFar} OD`,
      sub: `${semesterSummary.cancelledCount} cancelled`,
      accent: [79, 70, 229],
    },
  ];

  summaryCards.forEach((card, idx) => {
    const x = margin + idx * (boxWidth + boxGap);
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(x, summaryTop, boxWidth, boxHeight, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, x + 3, summaryTop + 5);

    doc.setFontSize(12);
    doc.setTextColor(card.accent[0], card.accent[1], card.accent[2]);
    doc.text(card.value, x + 3, summaryTop + 11.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(card.sub, x + 3, summaryTop + 16.5);
  });

  // Course Breakdown Section Title
  let cursorY = summaryTop + boxHeight + 9;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Course-Wise Attendance Summary', margin, cursorY);

  const tableRows = courseStats.map((s) => {
    const standing =
      s.heldSoFar === 0
        ? `Sem budget: ${s.totalSemBunksLeft} skips`
        : s.statusLabel !== 'Shortage'
          ? `Safe (Now: ${s.bunkBudgetNow}, Sem: ${s.totalSemBunksLeft})`
          : !s.isRecoverableInSem
            ? `Shortfall (Max ${s.maxPossiblePercent.toFixed(1)}%)`
            : `Need ${s.classesNeededToRecover} (${s.totalSemBunksLeft} sem left)`;
    return [
      s.course.code,
      s.course.name,
      s.course.type,
      String(s.attendedSoFar),
      String(s.heldSoFar),
      String(s.absentSoFar),
      String(s.totalSemesterClasses),
      `${s.currentPercent.toFixed(1)}%`,
      standing,
    ];
  });

  autoTable(doc, {
    startY: cursorY + 3,
    margin: { left: margin, right: margin },
    head: [
      [
        'Code',
        'Course Name',
        'Type',
        'Attended',
        'Held',
        'Absent',
        'Sem Total',
        'Attendance %',
        'Status / Bunk Budget',
      ],
    ],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: [30, 41, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 18 },
      2: { cellWidth: 15 },
      3: { halign: 'right', cellWidth: 16 },
      4: { halign: 'right', cellWidth: 12 },
      5: { halign: 'right', cellWidth: 13 },
      6: { halign: 'right', cellWidth: 17 },
      7: { halign: 'right', fontStyle: 'bold', cellWidth: 22 },
      8: { cellWidth: 38 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 7) {
        const rowStat = courseStats[data.row.index];
        if (rowStat && rowStat.heldSoFar > 0) {
          if (rowStat.currentPercent < target) {
            data.cell.styles.textColor = [220, 38, 38];
          } else if (rowStat.currentPercent < target + 4) {
            data.cell.styles.textColor = [217, 119, 6];
          } else {
            data.cell.styles.textColor = [5, 150, 105];
          }
        }
      }
    },
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? cursorY + 40;
  cursorY = finalY + 9;

  // Holidays & Schedule Exceptions (if any)
  const odOverrides = state.overrides.filter((o) => o.status === 'od');
  const cancelledOrResched = state.overrides.filter(
    (o) => o.status === 'cancelled' || o.status === 'rescheduled_out'
  );

  const specialDays = state.specialWorkingDays || [];

  if (
    state.holidays.length > 0 ||
    specialDays.length > 0 ||
    odOverrides.length > 0 ||
    cancelledOrResched.length > 0 ||
    state.extraClasses.length > 0
  ) {
    if (cursorY > 245) {
      doc.addPage();
      cursorY = 18;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Declared Holidays, Leaves & Schedule Adjustments', margin, cursorY);

    const courseMap = new Map(state.courses.map((c) => [c.id, c]));
    const dayLabels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const noteRows: string[][] = [];

    state.holidays.forEach((h) => {
      noteRows.push([
        h.startDate === h.endDate ? h.startDate : `${h.startDate} to ${h.endDate}`,
        h.kind.toUpperCase(),
        h.title,
      ]);
    });

    specialDays.forEach((sd) => {
      noteRows.push([
        sd.date,
        'WORKING DAY',
        `${sd.title} (Follows ${dayLabels[sd.followsDayOfWeek] || 'Day'} timetable)`,
      ]);
    });

    odOverrides.forEach((ov) => {
      const c = courseMap.get(ov.courseId);
      noteRows.push([
        ov.date,
        'OD / MEDICAL',
        `${c?.code || ''} ${c?.name || ''} — ${ov.note || 'Excused leave (Counted present)'}`,
      ]);
    });

    cancelledOrResched.forEach((ov) => {
      const c = courseMap.get(ov.courseId);
      noteRows.push([
        ov.date,
        ov.status === 'cancelled' ? 'CANCELLED' : 'RESCHEDULED',
        `${c?.code || ''} ${c?.name || ''}${
          ov.rescheduledToDate ? ` -> ${ov.rescheduledToDate}` : ''
        }${ov.note ? ` (${ov.note})` : ''}`,
      ]);
    });

    state.extraClasses.forEach((ex) => {
      const c = courseMap.get(ex.courseId);
      noteRows.push([
        ex.date,
        'EXTRA CLASS',
        `${c?.code || ''} ${c?.name || ''} (${ex.startTime}–${ex.endTime}) · ${
          ex.reason || 'Makeup class'
        }`,
      ]);
    });

    autoTable(doc, {
      startY: cursorY + 3,
      margin: { left: margin, right: margin },
      head: [['Date(s)', 'Category', 'Details']],
      body: noteRows,
      theme: 'striped',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 2.2,
        textColor: [51, 65, 85],
      },
      headStyles: {
        fillColor: [71, 85, 105],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 8,
      },
      columnStyles: {
        0: { cellWidth: 38 },
        1: { cellWidth: 28, fontStyle: 'bold' },
      },
    });
  }

  // Page Footer
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    const pageHeight = doc.internal.pageSize.getHeight();
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generated by BunkWise Attendance Manager · Mandatory Threshold: ${target}%`,
      margin,
      pageHeight - 8
    );
    doc.text(`Page ${i} of ${pageCount}`, pageWidth - margin, pageHeight - 8, {
      align: 'right',
    });
  }

  const safeSlug = state.config.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  doc.save(`bunkwise-attendance-report-${safeSlug || 'semester'}-${todayStr}.pdf`);
}
