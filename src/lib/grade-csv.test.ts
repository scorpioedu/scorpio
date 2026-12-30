import { gradeCsv } from "./grade-csv";

it("exports sheet columns in view order and distinguishes zeros, pending and missing work", () => {
  const csv = gradeCsv({
    columns: ["C", "A", "B"].map((id) => ({ id, title: `Set "${id}"`, detail: "Period 1" })),
    students: [
      {
        name: "Lee, Lin",
        email: "student@demo.test",
        gradedCount: 1,
        averageScore: 0,
        cells: new Map([
          ["A", { score: null, graded: false }],
          ["C", { score: 0, graded: true }],
        ]),
      },
    ],
  });
  expect(csv.split("\r\n")).toEqual([
    '"Student Name","Email","Average","Set ""C"" · Period 1","Set ""A"" · Period 1","Set ""B"" · Period 1"',
    '"Lee, Lin","student@demo.test","0%","0%","Ungraded",',
  ]);
});

it("keeps summary columns and quotes formula-like names as text", () => {
  const csv = gradeCsv([
    {
      studentName: "=1+1",
      studentEmail: "",
      assignmentTitle: 'Test "1"',
      score: 7,
      totalPoints: 10,
      submittedAt: "",
    },
  ]);
  expect(csv).toContain(`"'=1+1","","Test ""1""",7,10,"70.00%",""`);
});
