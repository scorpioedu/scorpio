const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require("@firebase/rules-unit-testing");
const {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} = require("firebase/firestore");
const fs = require("node:fs");

let env;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-scorpio-security",
    firestore: {
      host: "127.0.0.1",
      port: Number((process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8188").split(":").pop()),
      rules: fs.readFileSync("firestore.rules", "utf8"),
    },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users/sa"), { role: "student", teacherId: "ta", organizationId: "a" });
    await setDoc(doc(db, "users/sb"), { role: "student", teacherId: "tb", organizationId: "b" });
    await setDoc(doc(db, "users/ta"), { role: "teacher", organizationId: "a" });
    await setDoc(doc(db, "canvases/canvas_sa_1"), {
      studentId: "sa",
      title: "Starter Blend",
      payload: JSON.stringify({ nodes: [], edges: [], strokes: [], viewport: { x: 0, y: 0, zoom: 1 } }),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });
}, 30000);

afterAll(async () => {
  await env?.cleanup();
});

const db = (id) => env.authenticatedContext(id).firestore();

test("unauthenticated users cannot read, list, create, update, or delete canvases", async () => {
  const anon = env.unauthenticatedContext().firestore();
  await assertFails(getDoc(doc(anon, "canvases/canvas_sa_1")));
  await assertFails(getDocs(query(collection(anon, "canvases"), where("studentId", "==", "sa"))));
  await assertFails(
    setDoc(doc(anon, "canvases/canvas_anon"), {
      studentId: "sa",
      title: "Anon",
      payload: "{}",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );
  await assertFails(updateDoc(doc(anon, "canvases/canvas_sa_1"), { title: "Hacked" }));
  await assertFails(deleteDoc(doc(anon, "canvases/canvas_sa_1")));
});

test("student can create, list, read, merge-update, and delete their own canvas", async () => {
  const sa = db("sa");
  const ref = doc(sa, "canvases/canvas_sa_new");

  await assertSucceeds(
    setDoc(
      ref,
      {
        studentId: "sa",
        title: "My Blend",
        payload: JSON.stringify({ nodes: [], edges: [], strokes: [], viewport: { x: 0, y: 0, zoom: 1 } }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ),
  );

  await assertSucceeds(getDoc(ref));
  await assertSucceeds(getDocs(query(collection(sa, "canvases"), where("studentId", "==", "sa"))));

  // Matches saveStudentCanvas() merge-update behavior
  await assertSucceeds(
    setDoc(
      ref,
      {
        studentId: "sa",
        title: "My Blend Updated",
        payload: JSON.stringify({ nodes: [], edges: [], strokes: [], viewport: { x: 10, y: 20, zoom: 1 } }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true },
    ),
  );

  await assertSucceeds(deleteDoc(ref));
});

test("other students and teachers cannot access, modify, or forge another student's canvas", async () => {
  for (const other of ["sb", "ta"]) {
    const otherDb = db(other);
    await assertFails(getDoc(doc(otherDb, "canvases/canvas_sa_1")));
    await assertFails(getDocs(query(collection(otherDb, "canvases"), where("studentId", "==", "sa"))));
    await assertFails(updateDoc(doc(otherDb, "canvases/canvas_sa_1"), { title: "Hijack" }));
    await assertFails(deleteDoc(doc(otherDb, "canvases/canvas_sa_1")));
    await assertFails(
      setDoc(doc(otherDb, `canvases/forged_${other}`), {
        studentId: "sa",
        title: "Forged",
        payload: "{}",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  }
});

test("canvases rules enforce allowed fields, title/payload limits, immutable studentId, and user-id collision guard", async () => {
  const sa = db("sa");

  // Extra field rejected
  await assertFails(
    setDoc(doc(sa, "canvases/bad_field"), {
      studentId: "sa",
      title: "Bad",
      payload: "{}",
      extra: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // Title > 200 chars rejected
  await assertFails(
    setDoc(doc(sa, "canvases/bad_title"), {
      studentId: "sa",
      title: "x".repeat(201),
      payload: "{}",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // Payload > 500,000 bytes rejected
  await assertFails(
    setDoc(doc(sa, "canvases/bad_payload"), {
      studentId: "sa",
      title: "Huge",
      payload: "x".repeat(500001),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // Cannot create canvas with an id matching an existing user doc
  await assertFails(
    setDoc(doc(sa, "canvases/sa"), {
      studentId: "sa",
      title: "Collision",
      payload: "{}",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }),
  );

  // Cannot reassign studentId on update
  await assertFails(updateDoc(doc(sa, "canvases/canvas_sa_1"), { studentId: "sb" }));
});
