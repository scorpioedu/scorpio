/**
 * Weekly usage read for the Monday review: per class, how many students are active, what was
 * assigned and turned in during the last 7 days, what is waiting for a grade, and which students
 * have not turned anything in yet. Counts only, no student names. READ-ONLY: it never writes.
 *
 *   node tools/weekly-usage.cjs            # the real project, with FIREBASE_* from .env.local
 *   node tools/weekly-usage.cjs --days 14  # a different window
 *   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node tools/weekly-usage.cjs   # the emulator
 *
 * Prints Markdown, so the output can be pasted into a Linear issue.
 */
const fs = require("fs");
const path = require("path");
const { cert, deleteApp, getApps, initializeApp } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");

function loadEnvLocal() {
  const file = process.env.SCORPIO_ENV_FILE || path.join(__dirname, "..", ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*(FIREBASE_[A-Z_]+)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]]) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}

function init() {
  if (process.env.FIRESTORE_EMULATOR_HOST) {
    initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || "demo-scorpio" });
    return `emulator at ${process.env.FIRESTORE_EMULATOR_HOST}`;
  }
  loadEnvLocal();
  const { FIREBASE_PROJECT_ID: projectId, FIREBASE_CLIENT_EMAIL: clientEmail } = process.env;
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY (in .env.local).",
    );
  }
  initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  });
  return `project ${projectId}`;
}

const ms = (v) => {
  if (!v) return 0;
  if (typeof v.toDate === "function") return v.toDate().getTime();
  const t = new Date(v).getTime();
  return Number.isNaN(t) ? 0 : t;
};

(async () => {
  const daysArg = process.argv.indexOf("--days");
  const days = daysArg > -1 ? Number(process.argv[daysArg + 1]) : 7;
  if (!Number.isFinite(days) || days <= 0) throw new Error("--days needs a positive number");
  const target = init();
  const db = getFirestore();
  const since = Date.now() - days * 24 * 60 * 60 * 1000;

  const [orgs, users, courses, assignments, submissions, errors] = await Promise.all([
    db.collection("organizations").select("name", "planId", "pilot").get(),
    db
      .collection("users")
      .select(
        "role",
        "organizationId",
        "teacherId",
        "courseId",
        "courseIds",
        "displayName",
        "name",
        "lastLoginAt",
        "createdAt",
      )
      .get(),
    db.collection("courses").select("name", "teacherId", "archived", "archivedAt").get(),
    db.collection("assignments").select("teacherId", "courseId", "createdAt").get(),
    db
      .collection("submissions")
      .select("assignmentId", "studentId", "courseId", "status", "submittedAt", "graded")
      .get(),
    db.collection("error_reports").where("status", "==", "open").get(),
  ]);

  const orgById = new Map(orgs.docs.map((d) => [d.id, d.data()]));
  const userById = new Map(users.docs.map((d) => [d.id, d.data()]));
  const classes = new Map(); // courseId -> stats
  for (const d of courses.docs) {
    const c = d.data();
    if (c.archived || c.archivedAt) continue;
    classes.set(d.id, {
      name: c.name || "Class",
      teacherId: c.teacherId,
      students: new Set(),
      active: 0,
      joined: 0,
      assigned: 0,
      turnedIn: 0,
      awaiting: 0,
      submitters: new Set(),
    });
  }

  let studentsTotal = 0;
  let studentsNoClass = 0;
  for (const d of users.docs) {
    const u = d.data();
    if (u.role !== "student") continue;
    studentsTotal += 1;
    const ids = [
      ...new Set([u.courseId, ...(Array.isArray(u.courseIds) ? u.courseIds : [])].filter(Boolean)),
    ];
    const joined = ids.filter((id) => classes.has(id));
    if (joined.length === 0) studentsNoClass += 1;
    for (const id of joined) {
      const c = classes.get(id);
      c.students.add(d.id);
      if (ms(u.lastLoginAt) >= since) c.active += 1;
      if (ms(u.createdAt) >= since) c.joined += 1;
    }
  }
  const courseOfAssignment = new Map();
  for (const d of assignments.docs) {
    const a = d.data();
    courseOfAssignment.set(d.id, a.courseId);
    const c = classes.get(a.courseId);
    if (c && ms(a.createdAt) >= since) c.assigned += 1;
  }
  for (const d of submissions.docs) {
    const s = d.data();
    if (s.status !== "submitted" && !s.submittedAt) continue; // drafts
    const c = classes.get(s.courseId || courseOfAssignment.get(s.assignmentId));
    if (!c) continue;
    c.submitters.add(s.studentId);
    if (ms(s.submittedAt) >= since) c.turnedIn += 1;
    if (!s.graded) c.awaiting += 1;
  }

  const rows = [...classes.values()]
    .filter((c) => c.students.size > 0)
    .map((c) => {
      const teacher = userById.get(c.teacherId) || {};
      const org = orgById.get(teacher.organizationId) || {};
      const never = [...c.students].filter((id) => !c.submitters.has(id)).length;
      return {
        ...c,
        teacher: teacher.displayName || teacher.name || "Unknown teacher",
        plan: org.pilot ? "pilot" : org.planId || "free",
        never,
      };
    })
    .sort((a, b) => a.teacher.localeCompare(b.teacher) || a.name.localeCompare(b.name));

  const sum = (key) => rows.reduce((n, r) => n + r[key], 0);
  const out = [];
  out.push(`## Scorpio usage, last ${days} days (${new Date().toISOString().slice(0, 10)})`, "");
  out.push(
    `Source: ${target}. Students: ${studentsTotal} (${studentsNoClass} not in any class). Open errors: ${errors.size}.`,
    "",
  );
  out.push(
    "| Teacher | Plan | Class | Students | Active | New students | Assigned | Turned in | Awaiting grade | Never turned in |",
  );
  out.push("|---|---|---|---|---|---|---|---|---|---|");
  for (const r of rows)
    out.push(
      `| ${r.teacher} | ${r.plan} | ${r.name} | ${r.students.size} | ${r.active} | ${r.joined} | ${r.assigned} | ${r.turnedIn} | ${r.awaiting} | ${r.never} |`,
    );
  if (rows.length === 0) out.push("| (no classes with students) | | | | | | | | | |");
  else
    out.push(
      `| **Total** | | ${rows.length} classes | ${rows.reduce((n, r) => n + r.students.size, 0)} | ${sum("active")} | ${sum("joined")} | ${sum("assigned")} | ${sum("turnedIn")} | ${sum("awaiting")} | ${sum("never")} |`,
    );
  out.push(
    "",
    `Active = signed in during the window. Assigned and Turned in count the window only; Awaiting grade and Never turned in count everything so far.`,
  );
  console.log(out.join("\n"));
  await Promise.all(getApps().map(deleteApp));
})().catch((e) => {
  console.error(e.message || e);
  process.exitCode = 1;
});
