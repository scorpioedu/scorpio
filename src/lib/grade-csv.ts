export interface GradeData {
  studentName: string;
  studentEmail: string;
  assignmentTitle: string;
  score: number | null;
  totalPoints: number;
  submittedAt: string;
}

export interface GradeSheetData {
  columns: { id: string; title: string; detail: string }[];
  students: {
    name: string;
    email: string;
    gradedCount: number;
    averageScore: number;
    cells: ReadonlyMap<string, { score: number | null; graded: boolean }>;
  }[];
}

// Treat user-supplied names and titles as text even in spreadsheet applications.
function field(value: string | number | null) {
  if (value === null) return "";
  if (typeof value === "number") return String(value);
  const prefix = /^\s*[=+@-]/.test(value) ? "'" : "";
  return `"${prefix}${value.replaceAll('"', '""')}"`;
}

export function gradeCsv(data: GradeData[] | GradeSheetData) {
  const rows = Array.isArray(data)
    ? [
        ["Student Name", "Email", "Assignment", "Score", "Total Points", "Percentage", "Date"],
        ...data.map((item) => [
          item.studentName,
          item.studentEmail,
          item.assignmentTitle,
          item.score,
          item.totalPoints,
          item.score === null || !item.totalPoints
            ? null
            : ((item.score / item.totalPoints) * 100).toFixed(2) + "%",
          item.submittedAt,
        ]),
      ]
    : [
        [
          "Student Name",
          "Email",
          "Average",
          ...data.columns.map((c) => `${c.title} · ${c.detail}`),
        ],
        ...data.students.map((student) => [
          student.name,
          student.email,
          student.gradedCount ? `${student.averageScore}%` : null,
          ...data.columns.map(({ id }) => {
            const cell = student.cells.get(id);
            if (!cell) return null;
            if (cell.score !== null) return `${cell.score}%`;
            return cell.graded ? "No score" : "Ungraded";
          }),
        ]),
      ];
  return rows.map((row) => row.map(field).join(",")).join("\r\n");
}
