/**
 * Seeds the local Firebase emulators with a demo teacher, class and student for trying the app.
 * Refuses to run against anything but the emulators. Test-only accounts and passwords.
 *
 *   npm run dev:emulators   (or with functions: npx firebase emulators:start --only auth,firestore,storage,functions --project demo-scorpio)
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 node tools/seed-emulator-demo.cjs
 *
 * Accounts: teacher@demo.test / demo-teacher-pass, student@demo.test / demo-student-pass,
 * otherteacher@demo.test / demo-other-pass (owns the library waypoints),
 * admin@demo.test / demo-admin-pass (admin claim, for /admin).
 * Made by hand through /signup (not by this script): solo@demo.test / demo-solo-pass, a student
 * with no class, for trying Study; solo2@demo.test / demo-solo-pass, made the same way to test sign-up
 * from a lesson page landing in Study.
 */
const { deleteApp, getApps, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error("Emulators only: set FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST");
}
initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || "demo-scorpio" });
const db = getFirestore();
const auth = getAuth();

async function account(email, password, displayName, profile) {
  let user;
  try {
    user = await auth.getUserByEmail(email);
  } catch {
    user = await auth.createUser({ email, password, displayName, emailVerified: true });
  }
  await auth.setCustomUserClaims(user.uid, {
    role: profile.role,
    organizationId: profile.organizationId || null,
  });
  await db
    .collection("users")
    .doc(user.uid)
    .set(
      {
        createdAt: new Date("2026-12-01T12:00:00Z"),
        email,
        displayName,
        name: displayName,
        ...profile,
      },
      { merge: true },
    );
  return user.uid;
}

(async () => {
  const lowBalance = process.argv.includes("--low-balance");
  const currentMonth = new Date().toISOString().slice(0, 7);
  await db
    .collection("organizations")
    .doc("demo-org")
    .set(
      {
        name: "Demo High School",
        planId: "department-monthly",
        subscriptionStatus: "active",
        aiBudgetLimit: 100,
        aiUsageCurrent: lowBalance ? 82 : 0,
        aiUsageMonth: currentMonth,
        aiFreeMonth: currentMonth,
        aiFreeUsedCents: lowBalance ? 82 : 0,
        aiUsageReserved: 0,
        createdAt: new Date("2026-12-01T12:00:00Z"),
      },
      { merge: true },
    );
  await db.collection("organizations").doc("other-org").set(
    {
      name: "Other School",
      planId: "department-monthly",
      subscriptionStatus: "active",
      aiBudgetLimit: 100,
      aiUsageCurrent: 0,
    },
    { merge: true },
  );

  const teacher = await account("teacher@demo.test", "demo-teacher-pass", "Demo Teacher", {
    role: "teacher",
    organizationId: "demo-org",
  });
  const other = await account("otherteacher@demo.test", "demo-other-pass", "Other Teacher", {
    role: "teacher",
    organizationId: "other-org",
  });
  await db.collection("courses").doc("demo-course").set(
    {
      name: "AP Physics 1",
      code: "DEMO-AP1",
      teacherId: teacher,
      organizationId: "demo-org",
      studentAi: true,
      createdAt: new Date(),
    },
    { merge: true },
  );
  const student = await account("student@demo.test", "demo-student-pass", "Demo Student", {
    role: "student",
    organizationId: "demo-org",
    teacherId: teacher,
    courseId: "demo-course",
  });

  // An active course assignment with Raise hints enabled, for trying assignment-view.
  await db
    .collection("assignments")
    .doc("demo-kinematics-raise")
    .set(
      {
        teacherId: teacher,
        organizationId: "demo-org",
        courseId: "demo-course",
        curriculumId: "ap-physics-1",
        title: "Kinematics & Free Fall Practice",
        description:
          "Use motion graphs and kinematic equations to analyze constant-acceleration motion. Raise hints are enabled if you get stuck.",
        dueDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
        gradingType: "ai",
        allowAIHelp: true,
        allowCalculator: true,
        answerKeySeparated: true,
        enableTabDetection: false,
        lockdownMode: false,
        type: "standard",
        createdAt: new Date(),
        questions: [
          {
            id: "q1",
            type: "multiple-choice",
            text: "An object is dropped from rest near Earth's surface (neglect air resistance). Which graph best represents its velocity as a function of time?",
            options: [
              "A horizontal line above the time axis",
              "A straight line starting at the origin with constant positive slope",
              "A parabola opening upward",
              "A curve that flattens out as time increases",
            ],
            points: 10,
            apTopic: "1.3",
          },
          {
            id: "q2",
            type: "numerical",
            text: "A cart starts from rest and accelerates uniformly at $2.5\\,\\text{m/s}^2$ for $4.0\\,\\text{s}$. How far does it travel during this interval, in meters?",
            points: 10,
            apTopic: "1.4",
          },
          {
            id: "q3",
            type: "short-answer",
            text: "A ball is thrown straight upward and returns to the thrower's hand. Explain what happens to its velocity and acceleration at the highest point of its path.",
            points: 10,
            apTopic: "1.4",
          },
        ],
      },
      { merge: true },
    );

  await db
    .collection("assignmentSolutions")
    .doc("demo-kinematics-raise")
    .set(
      {
        assignmentId: "demo-kinematics-raise",
        teacherId: teacher,
        organizationId: "demo-org",
        solutions: {
          q1: {
            answer: "A straight line starting at the origin with constant positive slope",
            explanation: "Constant gravitational acceleration produces a linear v-t graph.",
          },
          q2: {
            answer: "20",
            explanation: "Using x = (1/2) a t^2 = 0.5 * 2.5 * 4^2 = 20 m.",
          },
          q3: {
            answer:
              "Velocity is instantaneously zero, while acceleration remains 9.8 m/s^2 downward.",
            explanation: "Gravity acts continuously even at the turning point.",
          },
        },
      },
      { merge: true },
    );

  // A library waypoint in the legacy seeded shape (answers inline, no question ids), for the migration.
  await db
    .collection("assignments")
    .doc("legacy-waypoint")
    .set({
      teacherId: other,
      organizationId: "other-org",
      visibility: "global",
      title: "Legacy Kinematics Waypoint",
      description: "Seeded the old way",
      topic: "kinematics",
      createdAt: new Date(),
      questions: [
        {
          type: "multiple-choice",
          text: "Area under a v-t graph?",
          options: ["Acceleration", "Displacement"],
          answer: "Displacement",
        },
        {
          type: "numerical",
          text: "A car accelerates from rest at 3 m/s² for 6 s. Final velocity?",
          answer: "18 m/s",
        },
      ],
    });
  // Admin console: an operator with the admin claim, AI usage in both orgs, one access request.
  const adminUid = await account("admin@demo.test", "demo-admin-pass", "Demo Admin", {
    role: "teacher",
    organizationId: "other-org",
  });
  await auth.setCustomUserClaims(adminUid, { admin: true });
  const types = ["tutor", "grading", "practice", "notebook", "navigation"];
  const batch = db.batch();
  for (let i = 0; i < 60; i++) {
    const org = i % 3 === 0 ? "other-org" : "demo-org";
    batch.set(db.collection("usage_analytics").doc(`demo-usage-${i}`), {
      organizationId: org,
      userId: org === "demo-org" ? teacher : other,
      type: types[i % types.length],
      inputTokens: 800 + (i % 7) * 120,
      outputTokens: 300 + (i % 5) * 90,
      costCents: 0.12 + (i % 4) * 0.05,
      timestamp: new Date(Date.now() - (i % 24) * 24 * 60 * 60 * 1000 - i * 60000),
    });
  }
  batch.set(
    db.collection("accessRequests").doc("demo-request"),
    {
      name: "Jordan Rivera",
      email: "jordan@lincoln.test",
      institution: "Lincoln High School",
      role: "high_school_teacher",
      message: "Teaching two sections of AP Physics 1 next semester.",
      status: "pending",
      createdAt: new Date(Date.now() - 5 * 60 * 60 * 1000),
    },
    { merge: true },
  );

  const now = Date.now();
  const teacherNotifications = [
    {
      id: "demo-notif-1",
      kind: "submission_ready",
      title: "12 submissions waiting for review across Kinematics & Free Fall Practice",
      detail:
        "AP Physics 1 · Auto-graded numeric & multiple-choice scores are ready for final review",
      href: "/teacher/assignment-view?id=demo-kinematics-raise&tab=results",
      createdAt: new Date(now - 14 * 60 * 1000),
      readAt: null,
    },
    {
      id: "demo-notif-2",
      kind: "support_reply",
      title: "Reply from Scorpio on your worksheet export ticket",
      detail: "We fixed tall fraction clipping in PDF exports and added an Open action here.",
      quote: "My LaTeX fractions were clipped in the worksheet PDF export.",
      body: "Hi Demo — we updated the worksheet PDF layout so tall fractions wrap cleanly without clipping. Open your assignments to export again and let us know if anything still looks off.",
      href: "/teacher/assignments",
      createdAt: new Date(now - 45 * 60 * 1000),
      readAt: null,
    },
    {
      id: "demo-notif-3",
      kind: "weekly_digest",
      title: "Weekly class summary for AP Physics 1",
      detail: "12 turned in · 1 common misconception flagged in Free Fall graphs",
      href: "/teacher/grades",
      createdAt: new Date(now - 3 * 60 * 60 * 1000),
      readAt: null,
    },
    {
      id: "demo-notif-7",
      kind: "assignment_created",
      title: "Green Impact metrics updated for your department",
      detail: "Review estimated energy, water, and paper savings for AP Physics 1",
      href: "/teacher/sustainability",
      createdAt: new Date(now - 6 * 60 * 60 * 1000),
      readAt: null,
    },
    {
      id: "demo-notif-4",
      kind: "billing",
      title: "You earned $5 of AI credit",
      detail: "Jordan Rivera got their first class results",
      href: "/teacher/network/billing",
      createdAt: new Date(now - 22 * 60 * 60 * 1000),
      readAt: new Date(now - 20 * 60 * 60 * 1000),
    },
    {
      id: "demo-notif-5",
      kind: "class_joined",
      title: "Demo Student joined AP Physics 1",
      detail: "View your class roster",
      href: "/teacher/students",
      createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000),
      readAt: new Date(now - 2 * 24 * 60 * 60 * 1000 + 30 * 60 * 1000),
    },
    {
      id: "demo-notif-6",
      kind: "department",
      title: "Shared with Demo High School",
      detail: "Other Teacher shared Newton's Laws Practice",
      href: "/teacher/waypoints",
      createdAt: new Date(now - 4 * 24 * 60 * 60 * 1000),
      readAt: new Date(now - 4 * 24 * 60 * 60 * 1000 + 60 * 60 * 1000),
    },
  ];
  for (const item of teacherNotifications) {
    const { id, ...data } = item;
    batch.set(db.collection("users").doc(teacher).collection("notifications").doc(id), data);
  }

  const studentNotifications = [
    {
      id: "demo-notif-1",
      kind: "submission_graded",
      title: "Results ready: Kinematics & Free Fall Quiz (90%)",
      detail: "18/20 · Teacher feedback and step-by-step explanations are available",
      href: "/student/assignment-view?id=demo-kinematics-raise&from=grades",
      createdAt: new Date(now - 20 * 60 * 1000),
      readAt: null,
    },
    {
      id: "demo-notif-2",
      kind: "assignment_due",
      title: "Due tomorrow: Kinematics & Free Fall Practice",
      detail: "AP Physics 1 · 11:59 PM PST",
      href: "/student/assignment-view?id=demo-kinematics-raise",
      createdAt: new Date(now - 2 * 60 * 60 * 1000),
      readAt: null,
    },
    {
      id: "demo-notif-3",
      kind: "support_reply",
      title: "Reply from Scorpio on your Formula vault question",
      detail: "Open Study in the sidebar and select Formula vault to view class equations.",
      quote: "Where do I find the kinematics formulas?",
      body: "Hi Demo — open Study in the sidebar and select Formula vault to see all constant-acceleration equations enabled for AP Physics 1.",
      href: "/student/vault",
      createdAt: new Date(now - 5 * 60 * 60 * 1000),
      readAt: null,
    },
    {
      id: "demo-notif-4",
      kind: "assignment_created",
      title: "New assignment: Kinematics & Free Fall Practice",
      detail: "AP Physics 1 · Due Dec 22",
      href: "/student/assignment-view?id=demo-kinematics-raise",
      createdAt: new Date(now - 28 * 60 * 60 * 1000),
      readAt: new Date(now - 24 * 60 * 60 * 1000),
    },
  ];
  for (const item of studentNotifications) {
    const { id, ...data } = item;
    batch.set(db.collection("users").doc(student).collection("notifications").doc(id), data);
  }

  const adminNotifications = [
    {
      id: "demo-admin-notif-1",
      kind: "department",
      title: "New teacher access request from Lincoln High School",
      detail: "Jordan Rivera requested AP Physics 1 access",
      href: "/admin/access",
      createdAt: new Date(now - 35 * 60 * 1000),
      readAt: null,
    },
    {
      id: "demo-admin-notif-2",
      kind: "support_reply",
      title: "2 open support tickets awaiting review",
      detail: "View inbox tickets and reply directly from the admin console",
      href: "/admin/feedback",
      createdAt: new Date(now - 3 * 60 * 60 * 1000),
      readAt: null,
    },
  ];
  for (const item of adminNotifications) {
    const { id, ...data } = item;
    batch.set(db.collection("users").doc(adminUid).collection("notifications").doc(id), data);
  }

  // Opt-in examples for local admin review. Ordinary seed runs keep the original queue.
  if (
    process.env.NEXT_PUBLIC_TEACHER_LOOKUP === "mock" &&
    process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true" &&
    process.env.FIREBASE_PROJECT_ID === "demo-scorpio"
  ) {
    for (const name of ["Alex Rivera", "Jordan Kim", "Sam Chen", "Taylor Lee"]) {
      const id = name.toLowerCase().replace(" ", "-");
      batch.set(db.collection("accessRequests").doc("lookup-" + id), {
        name,
        email: id + "@demo.example",
        institution: "Demo High School",
        role: "high_school_teacher",
        status: "pending",
        createdAt: new Date(now),
      });
    }
  }

  await batch.commit();

  console.log(
    "Seeded demo-org, demo-course, four accounts, notifications, AI usage, an access request and one legacy waypoint.",
  );
  await Promise.all(getApps().map(deleteApp));
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
