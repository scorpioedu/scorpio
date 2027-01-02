/** Populate the local demo teacher's courses, gradebook and grading queue with sample data. */
const fs = require("node:fs");
const path = require("node:path");
const { initializeApp, deleteApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

const projectId = process.env.FIREBASE_PROJECT_ID || "demo-scorpio";
if (
  projectId !== "demo-scorpio" ||
  ![process.env.FIRESTORE_EMULATOR_HOST, process.env.FIREBASE_AUTH_EMULATOR_HOST].every((host) =>
    /^(127\.0\.0\.1|localhost):\d+$/.test(host || ""),
  )
) {
  throw new Error("The teacher demo can only be seeded into the local demo-scorpio emulators.");
}

const app = initializeApp({ projectId });
const db = getFirestore(app);
const auth = getAuth(app);
const root = path.resolve(__dirname, "..");

function dateInSchoolDays(days) {
  const date = new Date();
  date.setHours(23, 59, 0, 0);
  const direction = Math.sign(days);
  for (let left = Math.abs(days); left > 0;) {
    date.setDate(date.getDate() + direction);
    if (date.getDay() !== 0 && date.getDay() !== 6) left--;
  }
  return date;
}

const day = 86_400_000;
const now = new Date();
const names = [
  "Ava Patel",
  "Ben Kim",
  "Chloe Rivera",
  "Dev Singh",
  "Elena Garcia",
  "Felix Chen",
  "Grace Wilson",
  "Hiro Tanaka",
  "Isla Morgan",
  "Jamal Brooks",
  "Kira Shah",
  "Leo Martin",
  "Maya Lewis",
  "Noah Park",
  "Omar Hassan",
  "Priya Rao",
  "Quinn Carter",
  "Rosa Nguyen",
  "Sam Jordan",
  "Taylor Reed",
  "Uma Davis",
];

function loadCurriculum(id) {
  const curriculum = require(path.join(root, "src/data/curricula", `${id}.json`));
  const dir = path.join(root, "content", id);
  const drafts = new Map();
  for (const filename of fs.readdirSync(dir).filter((name) => /^units-.*\.json$/.test(name))) {
    for (const draft of require(path.join(dir, filename)).drafts) {
      drafts.set(draft.id, draft.problem);
    }
  }
  return { ...curriculum, drafts };
}

/** Keep answer keys and distractors separate, matching the published assignment format. */
function makeSet(curriculum, set, teacherId, courseId, organizationId, dueDate, count) {
  const draftIds = set.draftIds.slice(0, count);
  const answers = {};
  const distractors = {};
  const solutions = {};
  const questions = draftIds.map((id, index) => {
    const problem = curriculum.drafts.get(id);
    if (!problem) throw new Error(`Missing problem ${id} in ${curriculum.id}`);
    const questionId = `q${index + 1}`;
    answers[questionId] = problem.correctAnswer;
    if (problem.distractors?.length) distractors[questionId] = problem.distractors;
    if (problem.solution) solutions[questionId] = problem.solution;
    return {
      id: questionId,
      text: problem.text,
      type: problem.type,
      points: problem.points,
      apTopic: problem.apTopic,
      ...(problem.options ? { options: problem.options } : {}),
      ...(problem.tolerance !== undefined ? { tolerance: problem.tolerance } : {}),
    };
  });
  const totalPoints = questions.reduce((total, question) => total + question.points, 0);
  const createdAt = dueDate
    ? new Date(Math.min(now.getTime() - day, dueDate.getTime() - 5 * day))
    : now;
  return {
    assignment: {
      title: set.title,
      description: set.description,
      teacherId,
      courseId,
      organizationId,
      visibility: courseId ? "private" : "global",
      curriculumId: curriculum.id,
      curriculumSetKey: set.key,
      apCourse: curriculum.apCourse,
      apUnit: set.unit,
      apTopics: set.topics,
      gradingType: "ai",
      type: "standard",
      questions,
      totalPoints,
      rubric: null,
      answerKeySeparated: true,
      contentSource: "scorpio-reviewed",
      contentDraftIds: draftIds,
      allowAIHelp: false,
      allowCalculator: true,
      dueDate,
      createdAt,
      ...(courseId ? { firstPublishedAt: createdAt } : {}),
    },
    key: { answers, distractors, rubric: "", teacherId },
    solutions: { solutions, teacherId },
  };
}

function addSubmission(group, assignmentId, set, student, studentIndex, setIndex, pending) {
  const { assignment, key } = set;
  const id = `${student.id}_${assignmentId}`;
  const submittedAt = new Date(
    Math.min(now.getTime() - 60_000, assignment.dueDate.getTime() - day),
  );
  let earnedPoints = 0;
  const answers = assignment.questions.map((question, questionIndex) => {
    const correct = key.answers[question.id];
    const wrong = key.distractors[question.id]?.[0];
    const missed = (studentIndex * 7 + questionIndex * 13 + setIndex * 3) % 11 < 3;
    const held = pending && questionIndex === assignment.questions.length - 1;
    const answer = missed ? wrong?.answer || "" : correct;
    const base = { questionId: question.id, questionText: question.text, answer };
    if (held) return { ...base, reviewFlag: "Check this response", maxPoints: question.points };
    const score = missed ? 0 : question.points;
    earnedPoints += score;
    const method = question.type === "numeric" ? "numeric" : "exact";
    const misconceptions = missed && wrong ? [wrong.misconception] : [];
    for (const tag of misconceptions) {
      group.push([
        `misconception_events/${id}_${question.id}_${tag}`,
        {
          submissionId: id,
          assignmentId,
          assignmentTitle: assignment.title,
          studentId: student.id,
          teacherId: assignment.teacherId,
          organizationId: assignment.organizationId,
          courseId: assignment.courseId,
          questionId: question.id,
          tag,
          apCourse: assignment.apCourse,
          apUnit: assignment.apUnit,
          apTopic: question.apTopic,
          scoreFraction: 0,
          method,
          note: null,
          final: !pending,
          createdAt: submittedAt,
        },
      ]);
    }
    return {
      ...base,
      score,
      maxPoints: question.points,
      method,
      feedback: missed ? "Review the concept and try this calculation again." : "Correct.",
      reasoning: "",
      misconceptions,
    };
  });
  group.push([
    `submissions/${id}`,
    {
      assignmentId,
      studentId: student.id,
      studentName: student.name,
      studentEmail: student.email,
      teacherId: assignment.teacherId,
      courseId: assignment.courseId,
      status: pending ? "pending_review" : "graded",
      graded: !pending,
      submittedAt,
      updatedAt: submittedAt,
      enrolledAtSubmission: true,
      isLate: false,
      answers,
      totalPoints: assignment.totalPoints,
      earnedPoints,
      ...(pending
        ? { gradingError: "Answer needs teacher review" }
        : {
            score: Math.round((earnedPoints / assignment.totalPoints) * 100),
            gradedAt: submittedAt,
          }),
    },
  ]);
}

async function main() {
  const teacher = await auth.getUserByEmail("teacher@demo.test");
  const publisher = await auth.getUserByEmail("otherteacher@demo.test");
  const student = await auth.getUserByEmail("student@demo.test");
  const profile = (await db.doc(`users/${teacher.uid}`).get()).data();
  const organizationId = profile.organizationId;
  const baseClass = (await db.doc("courses/demo-course").get()).data();
  if (!baseClass || baseClass.teacherId !== teacher.uid)
    throw new Error("Seed the base demo first.");

  const ids = ["ap-physics-1", "ap-physics-2", "ap-physics-c-mech", "ap-physics-c-em"];
  // The optional curriculum files are not tracked in Git. Keep the base demo usable on a fresh checkout.
  if (!ids.every((id) => fs.existsSync(path.join(root, "content", id)))) {
    console.log("Skipping the extended teacher demo because local curriculum files are missing.");
    return;
  }
  const curricula = ids.map(loadCurriculum);
  const existingAssignments = new Set(
    (await db.collection("assignments").get()).docs.map((doc) => doc.id),
  );
  const existingUsers = new Set(
    (await db.collection("users").where("teacherId", "==", teacher.uid).get()).docs.map(
      (doc) => doc.id,
    ),
  );
  const existingClasses = new Set(
    (await db.collection("courses").where("teacherId", "==", teacher.uid).get()).docs.map(
      (doc) => doc.id,
    ),
  );
  const groups = [];
  const addSet = (id, result) => [
    [`assignments/${id}`, result.assignment],
    [`assignment_keys/${id}`, result.key],
    [`assignment_solutions/${id}`, result.solutions],
  ];

  // Publish the checked course sets locally so unassigned sets can also be explored and assigned.
  for (const curriculum of curricula) {
    for (const set of curriculum.sets.filter((s) => s.draftIds.length > 0)) {
      const id = `demo-library-${curriculum.id}-${set.key}`;
      if (!existingAssignments.has(id)) {
        groups.push(
          addSet(
            id,
            makeSet(curriculum, set, publisher.uid, null, null, null, set.draftIds.length),
          ),
        );
      }
    }
  }

  const primaryClassId =
    !baseClass.curriculumId || baseClass.curriculumId === "ap-physics-1"
      ? "demo-course"
      : "demo-rich-class-ap1";
  const classes = [
    {
      id: primaryClassId,
      curriculum: curricula[0],
      name: "AP Physics 1 · Period 3",
      code: "DEMO-RICH-AP1",
      first: 0,
      count: 12,
      due: [-18, -15, -12, -9, -6, -3, -1, 2, 5],
    },
    {
      id: "demo-rich-class-ap2",
      curriculum: curricula[1],
      name: "AP Physics 2 · Period 5",
      code: "DEMO-AP2",
      first: 12,
      count: 9,
      due: [-12, -7, -2, 2, 6],
    },
  ];

  if (primaryClassId === "demo-course" && !baseClass.curriculumId) {
    await db.doc("courses/demo-course").update({ curriculumId: "ap-physics-1" });
  }

  for (const classroom of classes) {
    if (!existingClasses.has(classroom.id)) {
      groups.push([
        [
          `courses/${classroom.id}`,
          {
            name: classroom.name,
            code: classroom.code,
            teacherId: teacher.uid,
            organizationId,
            curriculumId: classroom.curriculum.id,
            studentAi: false,
            createdAt: new Date(now.getTime() - 45 * day),
          },
        ],
      ]);
    }
    const roster = Array.from({ length: classroom.count }, (_, i) => {
      const id = `demo-rich-student-${classroom.first + i + 1}`;
      const name = names[classroom.first + i];
      return { id, name, email: `${id}@demo.test` };
    });
    for (const member of roster) {
      if (!existingUsers.has(member.id))
        groups.push([
          [
            `users/${member.id}`,
            {
              email: member.email,
              name: member.name,
              displayName: member.name,
              role: "student",
              teacherId: teacher.uid,
              courseId: classroom.id,
              organizationId,
              classIds: [classroom.id],
              createdAt: new Date(now.getTime() - 33 * day),
            },
          ],
        ]);
    }
    if (classroom.id === "demo-course") {
      roster.unshift({ id: student.uid, name: "Demo Student", email: student.email });
    }

    for (const [index, due] of classroom.due.entries()) {
      const set = classroom.curriculum.sets[index];
      const id = `demo-rich-${classroom.curriculum.id}-${set.key}`;
      if (existingAssignments.has(id)) continue;
      const result = makeSet(
        classroom.curriculum,
        set,
        teacher.uid,
        classroom.id,
        organizationId,
        dateInSchoolDays(due),
        5,
      );
      const group = addSet(id, result);
      const handedIn =
        due < -7
          ? roster.length
          : due < 0
            ? Math.max(1, roster.length - (index % 3) - 1)
            : due < 5
              ? Math.floor(roster.length / 2)
              : 0;
      for (let i = 0; i < handedIn; i++) {
        addSubmission(group, id, result, roster[i], i, index, due >= -3 && (i + index) % 3 === 0);
      }
      groups.push(group);
    }

    // A written reasoning assignment gives the teacher some genuinely manual work to grade.
    if (classroom.id === primaryClassId) {
      const id = "demo-rich-written-reasoning";
      if (!existingAssignments.has(id)) {
        const questions = [
          {
            id: "q1",
            type: "text",
            points: 10,
            apTopic: "2.3",
            text: "A book rests on a table. Explain why its normal force and weight are balanced.",
          },
          {
            id: "q2",
            type: "text",
            points: 10,
            apTopic: "2.3",
            text: "Identify a Newton's third-law force pair for the book and explain why the two forces act on different objects.",
          },
        ];
        const modelAnswers = [
          "The book has zero acceleration, so the upward normal force equals its downward weight.",
          "The table pushes upward on the book, and the book pushes down on the table. The forces act on different objects.",
        ];
        const group = addSet(id, {
          assignment: {
            title: "Explain your reasoning: forces",
            description: "Use complete sentences and identify the objects involved in each force.",
            teacherId: teacher.uid,
            organizationId,
            courseId: classroom.id,
            visibility: "private",
            curriculumId: classroom.curriculum.id,
            apCourse: classroom.curriculum.apCourse,
            apUnit: 2,
            apTopics: ["2.3"],
            gradingType: "manual",
            type: "standard",
            questions,
            totalPoints: 20,
            rubric: null,
            answerKeySeparated: true,
            allowAIHelp: false,
            dueDate: null,
            createdAt: new Date(now.getTime() - 2 * day),
            firstPublishedAt: new Date(now.getTime() - 2 * day),
          },
          key: {
            answers: { q1: modelAnswers[0], q2: modelAnswers[1] },
            rubric: "Award credit for the force directions and the objects they act on.",
            teacherId: teacher.uid,
          },
          solutions: {
            solutions: { q1: modelAnswers[0], q2: modelAnswers[1] },
            teacherId: teacher.uid,
          },
        });
        for (const [index, member] of roster.slice(1, 7).entries()) {
          group.push([
            `submissions/${member.id}_${id}`,
            {
              assignmentId: id,
              studentId: member.id,
              studentName: member.name,
              studentEmail: member.email,
              teacherId: teacher.uid,
              courseId: classroom.id,
              status: "submitted",
              graded: false,
              totalPoints: 20,
              earnedPoints: null,
              submittedAt: new Date(now.getTime() - (index + 1) * 3600000),
              enrolledAtSubmission: true,
              isLate: false,
              answers: questions.map((question, i) => ({
                questionId: question.id,
                questionText: question.text,
                answer:
                  index % 2 === 0
                    ? modelAnswers[i]
                    : i === 0
                      ? "The forces cancel because the book is stationary."
                      : "The table pushes up and the book pushes down.",
              })),
            },
          ]);
        }
        groups.push(group);
      }
    }
  }

  // Commit each assignment together with its keys and submissions. Reruns skip existing IDs, so
  // changes made while exploring the demo survive.
  let batch = db.batch();
  let queued = 0;
  let written = 0;
  for (const group of groups) {
    if (queued + group.length > 400) {
      await batch.commit();
      batch = db.batch();
      queued = 0;
    }
    for (const [documentPath, data] of group) batch.create(db.doc(documentPath), data);
    queued += group.length;
    written += group.length;
  }
  if (queued) await batch.commit();
  console.log(
    `Teacher demo ready: created ${written} sample records across courses, rosters, assignments and submissions.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => deleteApp(app));
