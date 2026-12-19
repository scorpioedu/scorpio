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
const admin = require("firebase-admin");
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error("Emulators only: set FIRESTORE_EMULATOR_HOST and FIREBASE_AUTH_EMULATOR_HOST");
}
admin.initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || "demo-scorpio" });
const db = admin.firestore();
const auth = admin.auth();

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
      { email, displayName, name: displayName, createdAt: new Date(), ...profile },
      { merge: true },
    );
  return user.uid;
}

(async () => {
  await db.collection("organizations").doc("demo-org").set(
    {
      name: "Demo High School",
      planId: "department-monthly",
      subscriptionStatus: "active",
      aiBudgetLimit: 100,
      aiUsageCurrent: 0,
      aiUsageReserved: 0,
      createdAt: new Date(),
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
      title: "12 waiting for review",
      detail: "Kinematics & Free Fall Practice · AP Physics 1",
      href: "/teacher/assignment-view?id=demo-kinematics-raise&tab=results",
      createdAt: new Date(now - 14 * 60 * 1000),
      readAt: null,
    },
    {
      id: "demo-notif-2",
      kind: "support_reply",
      title: "Reply from Scorpio",
      detail: "We fixed the equation formatting in your Physics 1 export.",
      quote: "My LaTeX fractions were clipped in the worksheet PDF export.",
      body: "Hi Demo — we updated the worksheet PDF layout so tall fractions wrap cleanly without clipping. Try exporting again and let us know if anything still looks off.",
      createdAt: new Date(now - 45 * 60 * 1000),
      readAt: null,
    },
    {
      id: "demo-notif-3",
      kind: "weekly_digest",
      title: "Weekly class summary",
      detail: "AP Physics 1 · 12 turned in, 1 common mistake",
      href: "/teacher/grades",
      createdAt: new Date(now - 3 * 60 * 60 * 1000),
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
      title: "Results ready: Kinematics Quiz",
      detail: "18/20 (90%) · Feedback available",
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
      title: "Reply from Scorpio",
      detail: "Open Study in the sidebar and click Formula vault.",
      quote: "Where do I find the kinematics formulas?",
      body: "Hi Demo — open Study in the sidebar and select Formula vault to see all constant-acceleration equations enabled for AP Physics 1.",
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

  await batch.commit();

  console.log(
    "Seeded demo-org, demo-course, four accounts, notifications, AI usage, an access request and one legacy waypoint.",
  );
  await Promise.all(admin.apps.map((a) => a.delete()));
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
