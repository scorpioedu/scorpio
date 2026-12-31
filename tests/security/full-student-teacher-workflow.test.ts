import { NextRequest } from 'next/server';
import * as admin from 'firebase-admin';
import {
  initializeTestEnvironment,
  assertSucceeds,
  assertFails,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { ref, uploadBytes, getBytes } from 'firebase/storage';
import * as fs from 'node:fs';

jest.mock('../../src/lib/firebase-admin', () => {
  const admin = jest.requireActual<typeof import('firebase-admin')>('firebase-admin');
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Emulator required');
  if (!admin.apps.length) admin.initializeApp({ projectId: 'demo-scorpio-security' });
  return {
    adminDb: admin.firestore(),
    adminFieldWithValue: admin.firestore.FieldValue,
    adminAuth: {
      verifyIdToken: async (token: string) => ({
        uid: token,
        email: `${token}@example.test`,
        email_verified: true,
        auth_time: Math.floor(Date.now() / 1000),
        // RT-06: platform admins are identified by the `admin: true` custom claim, not a shared secret.
        ...(token === 'e2e-admin-root' ? { admin: true } : {}),
      }),
      deleteUser: jest.fn(async () => undefined),
    },
  };
});

import { POST as teacherCode } from '../../src/app/api/auth/teacher-code/route';
import { POST as register } from '../../src/app/api/auth/register/route';
import { POST as createCourse } from '../../src/app/api/courses/route';
import { PATCH as updateCourse } from '../../src/app/api/courses/[id]/route';
import { POST as enroll } from '../../src/app/api/student/enrollment/route';
import { POST as createAssignment, GET as getTeacherAssignment } from '../../src/app/api/assignments/route';
import { PATCH as updateAssignment } from '../../src/app/api/assignments/[id]/route';
import { POST as cloneAssignment } from '../../src/app/api/assignments/clone/route';
import { POST as submitAssignment } from '../../src/app/api/submissions/route';
import { POST as gradeSubmission } from '../../src/app/api/grade/route';
import { POST as tutorChat } from '../../src/app/api/student/tutor/route';
import { POST as notebookChat } from '../../src/app/api/notebook/chat/route';
import { POST as generatePortfolio } from '../../src/app/api/teacher/network/portfolio/route';
import { POST as cleanupStudent } from '../../src/app/api/teacher/students/cleanup/route';
import { GET as exportAccount, DELETE as deleteAccount } from '../../src/app/api/account/route';
import { adminDb } from '../../src/lib/firebase-admin';

const ADMIN_UID = 'e2e-admin-root';

const apiReq = (
  path: string,
  user: string | null,
  body?: unknown,
  method = 'POST',
  extraHeaders: Record<string, string> = {}
) =>
  new NextRequest(`http://localhost/api/${path}`, {
    method,
    headers: {
      ...(user ? { Authorization: `Bearer ${user}` } : {}),
      'Content-Type': 'application/json',
      ...extraHeaders,
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

describe('Full End-to-End Student-Teacher Workflow', () => {
  let env: RulesTestEnvironment;
  let originalFetch: typeof global.fetch;
  let modelCalls = 0;

  const TEACHER_UID = 'e2e-teacher-1';
  const COLLEAGUE_UID = 'e2e-teacher-2';
  const OUTSIDER_TEACHER_UID = 'e2e-teacher-outsider';
  const STUDENT_1_UID = 'e2e-student-1';
  const STUDENT_2_UID = 'e2e-student-2';

  let inviteCode: string;
  let colleagueInviteCode: string;
  let organizationId: string;
  let courseId: string;
  const CLASS_CODE = 'AP-PHYS-2026';
  let assignmentId: string;
  let submission1Id: string;
  let submission2Id: string;

  beforeAll(async () => {
    process.env.AI_PROVIDER = 'claude';
    process.env.ANTHROPIC_API_KEY = 'test-claude-key';
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET = 'demo-scorpio-security.appspot.com';

    originalFetch = global.fetch;
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (/generativelanguage|aiplatform/.test(url)) throw new Error('Unexpected Google AI request');
      if (url === 'https://api.anthropic.com/v1/messages') {
        modelCalls++;
        const bodyText = init?.body ? String(init.body) : '';
        let responsePayload: unknown = { text: 'Default AI response' };

        if (bodyText.includes('technical_reasoning') && bodyText.includes('student_feedback')) {
          // AI Grading prompt
          responsePayload = {
            score: 9.0,
            technical_reasoning: 'Student correctly applied F = ma and included Newtons (N), minor rounding note.',
            student_feedback: 'Great work applying Newton’s Second Law ($F = ma = 5 \\times 3 = 15\\text{ N}$)!',
            misconceptions: [],
          };
        } else if (bodyText.includes('masteryLevel') && bodyText.includes('aiSummary')) {
          // Student Portfolio synthesis prompt
          responsePayload = {
            strengths: ['Newtonian Mechanics', 'Free-body diagrams', 'Unit consistency'],
            weaknesses: ['Non-inertial reference frames'],
            masteryLevel: 'Advanced',
            aiSummary: 'The student demonstrates strong command of Newton’s laws and kinematic derivations.',
          };
        } else {
          // Socratic Tutor or Notebook Copilot prompt
          responsePayload =
            'Consider the net force acting on the mass: according to Newton’s Second Law, how do mass $m$ and acceleration $\\vec{a}$ relate to $\\vec{F}_{\\text{net}}$?';
        }

        const textStr =
          typeof responsePayload === 'string' ? responsePayload : JSON.stringify(responsePayload);

        return new Response(
          JSON.stringify({
            content: [{ type: 'text', text: textStr }],
            stop_reason: 'end_turn',
            usage: { input_tokens: 120, output_tokens: 80 },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return originalFetch(input, init);
    }) as typeof fetch;

    env = await initializeTestEnvironment({
      projectId: 'demo-scorpio-security',
      firestore: {
        host: '127.0.0.1',
        port: Number((process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8188').split(':').pop()),
        rules: fs.readFileSync('firestore.rules', 'utf8'),
      },
      storage: {
        host: '127.0.0.1',
        port: Number((process.env.FIREBASE_STORAGE_EMULATOR_HOST || '127.0.0.1:9298').split(':').pop()),
        rules: fs.readFileSync('storage.rules', 'utf8'),
      },
    });
  }, 30000);

  afterAll(async () => {
    global.fetch = originalFetch;
    await env?.cleanup();
    await Promise.all(admin.apps.filter(Boolean).map((app) => app!.delete()));
  });

  const clientDb = (uid: string) => env.authenticatedContext(uid).firestore();
  const clientStorage = (uid: string) => env.authenticatedContext(uid).storage();

  test('1. Teacher invite code generation, validation, and teacher registration', async () => {
    // Admin generates a teacher invite code
    const genRes = await teacherCode(
      apiReq('auth/teacher-code', ADMIN_UID, { action: 'generate', label: 'E2E Physics Teacher' })
    );
    expect(genRes.status).toBe(200);
    const genData = await genRes.json();
    expect(genData.code).toMatch(/^SCORP-[A-F0-9]{4}-[A-F0-9]{4}$/);
    inviteCode = genData.code;

    // Validate invite code before signup (public endpoint)
    const valRes = await teacherCode(
      apiReq('auth/teacher-code', null, { action: 'validate', code: inviteCode })
    );
    expect(valRes.status).toBe(200);
    expect(await valRes.json()).toEqual({ valid: true, organizationId: null });

    // Register teacher using the invite code
    const regRes = await register(
      apiReq('auth/register', TEACHER_UID, {
        role: 'teacher',
        name: 'Dr. Richard Feynman',
        code: inviteCode,
      })
    );
    expect(regRes.status).toBe(200);

    // Verify teacher profile and organization creation in Firestore
    const teacherProfileSnap = await getDoc(doc(clientDb(TEACHER_UID), 'users', TEACHER_UID));
    expect(teacherProfileSnap.exists()).toBe(true);
    const teacherProfile = teacherProfileSnap.data()!;
    expect(teacherProfile.role).toBe('teacher');
    expect(teacherProfile.displayName).toBe('Dr. Richard Feynman');
    expect(teacherProfile.organizationId).toBeTruthy();
    organizationId = teacherProfile.organizationId;

    // Verify organization document is readable by teacher and has active free starter budget
    const orgSnap = await assertSucceeds(
      getDoc(doc(clientDb(TEACHER_UID), 'organizations', organizationId))
    );
    expect(orgSnap.exists()).toBe(true);
    expect(orgSnap.data()!.ownerId).toBe(TEACHER_UID);
    // A new network starts with no spend cap and no paid balance; AI runs on the monthly free credit.
    expect(orgSnap.data()!.aiBudgetLimit).toBe(0);
    expect(orgSnap.data()!.aiPaidCents || 0).toBe(0);

    // Reusing the same invite code is rejected
    const reuseRes = await teacherCode(
      apiReq('auth/teacher-code', null, { action: 'validate', code: inviteCode })
    );
    expect((await reuseRes.json()).valid).toBe(false);
  });

  test('2. Teacher creates a class, customizes Equation Vault, and uploads class resources', async () => {
    // Teacher creates a class via /api/courses
    const courseRes = await createCourse(
      apiReq('courses', TEACHER_UID, {
        name: 'AP Physics C: Mechanics',
        code: CLASS_CODE,
      })
    );
    expect(courseRes.status).toBe(200);
    const courseData = await courseRes.json();
    expect(courseData.id).toBeTruthy();
    courseId = courseData.id;

    // Duplicate class code is rejected
    const dupRes = await createCourse(
      apiReq('courses', TEACHER_UID, {
        name: 'Duplicate Physics Class',
        code: CLASS_CODE,
      })
    );
    expect(dupRes.status).toBe(400);

    // Teacher configures Equation Vault for the class (restricts k3, adds custom formula)
    await assertSucceeds(
      updateDoc(doc(clientDb(TEACHER_UID), 'courses', courseId), {
        restrictedFormulaIds: ['k3'],
        customFormulas: [
          {
            id: 'custom-hooke',
            name: 'Hooke’s Law',
            latex: 'F_s = -kx',
            formula: 'Fs = -kx',
            description: 'Restoring force of an ideal spring',
            category: 'custom',
            isCustom: true,
          },
        ],
      })
    );

    // Teacher uploads a study resource for the class
    await assertSucceeds(
      setDoc(doc(clientDb(TEACHER_UID), 'resources', 'res-kinematics-guide'), {
        title: 'AP Physics Kinematics & Dynamics Reference Sheet',
        url: 'https://scorpioedu.org/resources/kinematics.pdf',
        type: 'document',
        teacherId: TEACHER_UID,
        courseId,
        createdAt: new Date(),
      })
    );

    // Teacher imports a roster placeholder student (as done by RosterImport CSV component)
    await assertSucceeds(
      setDoc(doc(clientDb(TEACHER_UID), 'users', 'roster-placeholder-1'), {
        email: 'invited.student@example.test',
        displayName: 'Invited Roster Student',
        teacherId: TEACHER_UID,
        role: 'student',
        createdAt: new Date(),
        status: 'pending_invite',
        importedBy: TEACHER_UID,
      })
    );
  });

  test('3. Students join the class (at registration and via dashboard enrollment)', async () => {
    // Student 1 signs up directly with the class code
    const s1Reg = await register(
      apiReq('auth/register', STUDENT_1_UID, {
        role: 'student',
        name: 'Alice Curie',
        code: CLASS_CODE,
      })
    );
    expect(s1Reg.status).toBe(200);

    // Verify Student 1's enrollment fields
    const s1Snap = await assertSucceeds(getDoc(doc(clientDb(STUDENT_1_UID), 'users', STUDENT_1_UID)));
    const s1Data = s1Snap.data()!;
    expect(s1Data.role).toBe('student');
    expect(s1Data.courseId).toBe(courseId);
    expect(s1Data.teacherId).toBe(TEACHER_UID);
    expect(s1Data.organizationId).toBe(organizationId);

    // Student 2 signs up without a class code, then joins via /api/student/enrollment
    const s2Reg = await register(
      apiReq('auth/register', STUDENT_2_UID, {
        role: 'student',
        name: 'Bob Maxwell',
      })
    );
    expect(s2Reg.status).toBe(200);
    expect((await getDoc(doc(clientDb(STUDENT_2_UID), 'users', STUDENT_2_UID))).data()!.courseId).toBeNull();

    // Student 2 enters class code on student dashboard
    const enrollRes = await enroll(
      apiReq('student/enrollment', STUDENT_2_UID, { code: CLASS_CODE })
    );
    expect(enrollRes.status).toBe(200);

    const s2Snap = await assertSucceeds(getDoc(doc(clientDb(STUDENT_2_UID), 'users', STUDENT_2_UID)));
    expect(s2Snap.data()!.courseId).toBe(courseId);
    expect(s2Snap.data()!.teacherId).toBe(TEACHER_UID);
    expect(s2Snap.data()!.organizationId).toBe(organizationId);

    // Teacher sees enrolled students in the class roster query
    const rosterSnap = await assertSucceeds(
      getDocs(
        query(
          collection(clientDb(TEACHER_UID), 'users'),
          where('courseId', '==', courseId),
          where('role', '==', 'student')
        )
      )
    );
    const enrolledIds = rosterSnap.docs.map((d) => d.id);
    expect(enrolledIds).toEqual(expect.arrayContaining([STUDENT_1_UID, STUDENT_2_UID]));

    // Students can read the course document (including custom vault formulas) and teacher's resources
    const studentCourseView = await assertSucceeds(
      getDoc(doc(clientDb(STUDENT_1_UID), 'courses', courseId))
    );
    expect(studentCourseView.data()!.name).toBe('AP Physics C: Mechanics');
    expect(studentCourseView.data()!.restrictedFormulaIds).toEqual(['k3']);
    expect(studentCourseView.data()!.customFormulas).toHaveLength(1);

    const studentResourcesSnap = await assertSucceeds(
      getDocs(
        query(collection(clientDb(STUDENT_1_UID), 'resources'), where('teacherId', '==', TEACHER_UID))
      )
    );
    expect(studentResourcesSnap.docs.map((d) => d.id)).toContain('res-kinematics-guide');
  });

  test('4. Teacher assigns an assignment to the class with separated answer key', async () => {
    const futureDueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const createRes = await createAssignment(
      apiReq('assignments', TEACHER_UID, {
        title: 'Unit 2: Newton’s Laws Problem Set',
        description: 'Complete all questions showing full units and vector directions.',
        topic: 'dynamics',
        courseId,
        visibility: 'network',
        dueDate: futureDueDate,
        timeLimit: 45,
        gradingType: 'manual',
        requireWorkSubmission: true,
        allowAIHelp: true,
        allowCalculator: true,
        enableTabDetection: true,
        lockdownMode: false,
        totalPoints: 100,
        rubric: 'Award partial credit for correct symbolic derivations even if arithmetic has minor errors.',
        questions: [
          {
            id: 'q1-mcq',
            text: 'Which of Newton’s laws states that an object at rest remains at rest unless acted upon by a net external force?',
            type: 'multiple-choice',
            options: ['First Law', 'Second Law', 'Third Law', 'Law of Universal Gravitation'],
            correctAnswer: 'First Law',
            points: 30,
          },
          {
            id: 'q2-tf',
            text: 'True or False: In an inertial reference frame, net force is always in the same direction as velocity.',
            type: 'true-false',
            options: ['True', 'False'],
            correctAnswer: 'False',
            points: 20,
          },
          {
            id: 'q3-free',
            text: 'A $5\\text{ kg}$ block is accelerated across a frictionless horizontal surface at $3\\text{ m/s}^2$. Calculate the magnitude of the net horizontal force and explain your steps.',
            type: 'text',
            correctAnswer: 'Using F = ma, F = (5 kg)(3 m/s^2) = 15 N.',
            points: 50,
          },
        ],
      })
    );
    expect(createRes.status).toBe(200);
    const created = await createRes.json();
    expect(created.id).toBeTruthy();
    assignmentId = created.id;

    // Teacher can fetch full assignment with merged answer key and rubric via GET /api/assignments
    const teacherViewRes = await getTeacherAssignment(
      new NextRequest(`http://localhost/api/assignments?id=${assignmentId}`, {
        headers: { Authorization: `Bearer ${TEACHER_UID}` },
      })
    );
    expect(teacherViewRes.status).toBe(200);
    const teacherAssignmentData = await teacherViewRes.json();
    expect(teacherAssignmentData.rubric).toContain('Award partial credit');
    expect(teacherAssignmentData.questions[0].correctAnswer).toBe('First Law');
    expect(teacherAssignmentData.questions[1].correctAnswer).toBe('False');
    expect(teacherAssignmentData.questions[2].correctAnswer).toContain('15 N');
  });

  test('5. Student receives sanitized assignment, uses study tools (Raise Tutor & Notebook), saves draft, uploads work, and submits', async () => {
    // Student queries assignments for their course (matching StudentAssignmentsPage query)
    const studentAssignmentsSnap = await assertSucceeds(
      getDocs(
        query(
          collection(clientDb(STUDENT_1_UID), 'assignments'),
          where('answerKeySeparated', '==', true),
          where('courseId', '==', courseId)
        )
      )
    );
    expect(studentAssignmentsSnap.size).toBe(1);
    const studentAssignment = studentAssignmentsSnap.docs[0].data();
    expect(studentAssignment.title).toBe('Unit 2: Newton’s Laws Problem Set');

    // Verify answer keys and rubric are stripped from the document students read
    for (const q of studentAssignment.questions) {
      expect(q).not.toHaveProperty('correctAnswer');
    }
    expect(studentAssignment.rubric).toBeNull();

    // Verify student is blocked from reading assignment_keys directly or via teacher API
    await assertFails(getDoc(doc(clientDb(STUDENT_1_UID), 'assignment_keys', assignmentId)));
    const studentKeyAttempt = await getTeacherAssignment(
      new NextRequest(`http://localhost/api/assignments?id=${assignmentId}`, {
        headers: { Authorization: `Bearer ${STUDENT_1_UID}` },
      })
    );
    expect(studentKeyAttempt.status).toBe(403);

    // Student asks Raise AI Tutor for a conceptual hint while working on Question 3
    const askTutor = (id: string | null = assignmentId) =>
      tutorChat(
        apiReq('student/tutor', STUDENT_1_UID, {
          message: 'I am working on Question 3. How do I relate mass and acceleration to force?',
          userId: STUDENT_1_UID,
          role: 'student',
          mode: 'tutor',
          chatHistory: [],
          assignmentId: id,
          assignmentContext: 'Question 3: A 5 kg block is accelerated at 3 m/s^2...',
        })
      );
    // Raise is off for students until the teacher turns it on for the class; a student cannot.
    const refused = await askTutor();
    expect(refused.status).toBe(403);
    expect((await refused.json()).code).toBe('student_ai_off');
    await assertFails(updateDoc(doc(clientDb(STUDENT_1_UID), 'courses', courseId), { studentAi: true }));
    const turnOn = await updateCourse(
      new NextRequest(`http://localhost/api/courses/${courseId}`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${TEACHER_UID}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ studentAi: true }),
      })
    );
    expect(turnOn.status).toBe(200);
    // Hints requested when creating the assignment were clamped off while Raise was off.
    // The teacher must now enable them for this particular assignment.
    expect(studentAssignment.allowAIHelp).toBe(false);
    const hintsOff = await askTutor();
    expect(hintsOff.status).toBe(403);
    expect((await hintsOff.json()).code).toBe('hints_off');
    const allowHints = await updateAssignment(
      apiReq(`assignments/${assignmentId}`, TEACHER_UID, { allowAIHelp: true }, 'PATCH')
    );
    expect(allowHints.status).toBe(200);
    const unbound = await askTutor(null);
    expect(unbound.status).toBe(403);
    expect((await unbound.json()).code).toBe('hints_off');
    expect(modelCalls).toBe(0);
    const tutorRes = await askTutor();
    expect(tutorRes.status).toBe(200);
    const tutorData = await tutorRes.json();
    expect(tutorData.response).toContain('Newton’s Second Law');

    // Student saves a tutor session log and a research notebook in Firestore
    await assertSucceeds(
      setDoc(doc(clientDb(STUDENT_1_UID), 'tutor_sessions', 'session-1'), {
        studentId: STUDENT_1_UID,
        updatedAt: new Date(),
        messages: [
          { role: 'user', content: 'How do I relate mass and acceleration to force?' },
          { role: 'assistant', content: tutorData.response },
        ],
      })
    );

    await assertSucceeds(
      setDoc(doc(clientDb(STUDENT_1_UID), 'notebooks', 'nb-1'), {
        studentId: STUDENT_1_UID,
        title: 'Unit 2 Dynamics Notes',
        content: '# Newton’s Second Law\n$\\vec{F}_{\\text{net}} = m\\vec{a}$',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
    );

    const nbChatRes = await notebookChat(
      apiReq('notebook/chat', STUDENT_1_UID, {
        studentId: STUDENT_1_UID,
        notebookContent: '# Newton’s Second Law\nF = ma',
        messages: [{ role: 'user', content: 'Summarize my notes on force.' }],
      })
    );
    expect(nbChatRes.status).toBe(200);

    // Student 1 saves a draft submission first
    const draftRes = await submitAssignment(
      apiReq('submissions', STUDENT_1_UID, {
        assignmentId,
        status: 'draft',
        answers: [
          { questionId: 'q1-mcq', answer: 'First Law' },
          { questionId: 'q2-tf', answer: '' },
          { questionId: 'q3-free', answer: 'Working on derivation...' },
        ],
      })
    );
    expect(draftRes.status).toBe(200);
    const draftJson = await draftRes.json();
    submission1Id = draftJson.id;
    expect(submission1Id).toBe(`${STUDENT_1_UID}_${assignmentId}`);

    // Verify draft status in Firestore
    const draftSnap = await assertSucceeds(
      getDoc(doc(clientDb(STUDENT_1_UID), 'submissions', submission1Id))
    );
    expect(draftSnap.data()!.status).toBe('draft');
    expect(draftSnap.data()!.graded).toBe(false);

    // Student 1 uploads handwritten work attachment to Firebase Storage
    const workPath = `submissions/${STUDENT_1_UID}/1700000000_free_body_diagram.pdf`;
    await assertSucceeds(
      uploadBytes(
        ref(clientStorage(STUDENT_1_UID), workPath),
        new TextEncoder().encode('%PDF-1.4 Free body diagram derivation F = 5 kg * 3 m/s^2 = 15 N'),
        { contentType: 'application/pdf' }
      )
    );
    const validStorageUrl = `https://firebasestorage.googleapis.com/v0/b/demo-scorpio-security.appspot.com/o/${encodeURIComponent(workPath)}?alt=media`;

    // Student 1 finalizes and submits the assignment (attempting to inject fake score is ignored)
    const finalSubmitRes = await submitAssignment(
      apiReq('submissions', STUDENT_1_UID, {
        submissionId: submission1Id,
        assignmentId,
        status: 'submitted',
        score: 100,
        earnedPoints: 100,
        graded: true,
        unfocusCount: 1,
        workFiles: [
          {
            name: 'free_body_diagram.pdf',
            type: 'application/pdf',
            size: 64,
            url: validStorageUrl,
          },
        ],
        answers: [
          { questionId: 'q1-mcq', answer: 'First Law', score: 30 },
          { questionId: 'q2-tf', answer: 'False', score: 20 },
          {
            questionId: 'q3-free',
            answer: 'By Newton’s Second Law, F = m * a = 5 kg * 3 m/s^2 = 15 N.',
            score: 50,
          },
        ],
      })
    );
    expect(finalSubmitRes.status).toBe(200);

    // Student 2 also submits the assignment (with some incorrect answers to test partial scoring)
    const s2SubmitRes = await submitAssignment(
      apiReq('submissions', STUDENT_2_UID, {
        assignmentId,
        status: 'submitted',
        unfocusCount: 0,
        answers: [
          { questionId: 'q1-mcq', answer: 'Second Law' }, // Incorrect (0/30)
          { questionId: 'q2-tf', answer: 'False' }, // Correct (20/20)
          {
            questionId: 'q3-free',
            answer: 'F = ma = 5 * 3 = 15 N', // AI graded (9/10 * 50 = 45/50)
          },
        ],
      })
    );
    expect(s2SubmitRes.status).toBe(200);
    submission2Id = (await s2SubmitRes.json()).id;
  });

  test('6. Teacher receives submissions, inspects student work files, runs AI grading, and saves manual grade overrides', async () => {
    // Teacher queries all submissions for the assignment (matching AssignmentDetailsPage / TeacherDashboard)
    const teacherSubsSnap = await assertSucceeds(
      getDocs(
        query(collection(clientDb(TEACHER_UID), 'submissions'), where('assignmentId', '==', assignmentId))
      )
    );
    expect(teacherSubsSnap.size).toBe(2);

    const sub1BeforeGrade = teacherSubsSnap.docs.find((d) => d.id === submission1Id)!.data();
    expect(sub1BeforeGrade.status).toBe('submitted');
    expect(sub1BeforeGrade.graded).toBe(false);
    expect(sub1BeforeGrade.earnedPoints).toBeNull();
    expect(sub1BeforeGrade.totalPoints).toBe(100);
    expect(sub1BeforeGrade.isLate).toBe(false);
    expect(sub1BeforeGrade.unfocusCount).toBe(1);
    expect(sub1BeforeGrade.studentName).toBe('Alice Curie');

    // Teacher can read Student 1's uploaded work file from Firebase Storage
    const workPath = `submissions/${STUDENT_1_UID}/1700000000_free_body_diagram.pdf`;
    const downloadedBytes = await assertSucceeds(
      getBytes(ref(clientStorage(TEACHER_UID), workPath))
    );
    expect(new TextDecoder().decode(downloadedBytes)).toContain('15 N');

    // Raise and assignment hints do not opt the class into AI grade drafts.
    const beforeGradeCalls = modelCalls;
    const denied = await gradeSubmission(apiReq('grade', TEACHER_UID, { submissionId: submission1Id }));
    expect(denied.status).toBe(403);
    expect((await denied.json()).code).toBe('grade_drafts_off');
    expect(modelCalls).toBe(beforeGradeCalls);
    expect((await adminDb.collection('submission_drafts').doc(submission1Id).get()).exists).toBe(false);
    await assertFails(
      updateDoc(doc(clientDb(STUDENT_1_UID), 'courses', courseId), { gradeDraftProvider: 'claude' })
    );
    const optIn = (teacher: string, provider: string) =>
      updateCourse(apiReq(`courses/${courseId}`, teacher, { gradeDraftProvider: provider }, 'PATCH'));
    expect((await optIn(STUDENT_1_UID, 'claude')).status).toBe(403);
    expect((await optIn(TEACHER_UID, 'gemini')).status).toBe(400);
    expect((await optIn(TEACHER_UID, 'claude')).status).toBe(200);

    // Teacher triggers AI-assisted grading via POST /api/grade for Student 1. What the AI scores is
    // a draft for the teacher: nothing is final and the student sees none of it.
    const grade1Res = await gradeSubmission(
      apiReq('grade', TEACHER_UID, { submissionId: submission1Id })
    );
    expect(grade1Res.status).toBe(200);
    const grade1Data = await grade1Res.json();
    // Q3: (9.0/10)*50 = 45/50, as a draft.
    expect(grade1Data).toMatchObject({ success: false, pendingReview: true });
    expect(grade1Data.reason).toMatch(/AI draft/);
    expect(grade1Data.drafts['q3-free'].score).toBe(45);
    expect(grade1Data.drafts['q3-free'].feedback).toContain('Newton’s Second Law');

    const grade2Res = await gradeSubmission(
      apiReq('grade', TEACHER_UID, { submissionId: submission2Id })
    );
    expect(grade2Res.status).toBe(200);
    const grade2Data = await grade2Res.json();
    expect(grade2Data.drafts['q3-free'].score).toBe(45);

    // The submission waits. The answers marked by code keep their scores; the written answer
    // carries nothing from the AI, and the student cannot reach the draft.
    const sub1Held = (
      await assertSucceeds(getDoc(doc(clientDb(STUDENT_1_UID), 'submissions', submission1Id)))
    ).data()!;
    expect(sub1Held.graded).toBe(false);
    expect(sub1Held.status).toBe('pending_review');
    expect(sub1Held.answers[0].score).toBe(30);
    expect(sub1Held.answers[1].score).toBe(20);
    expect(sub1Held.answers[2].score).toBeUndefined();
    expect(sub1Held.answers[2].feedback).toBeUndefined();
    expect(sub1Held.answers[2]).not.toHaveProperty('reasoning');
    expect(sub1Held.answers[2]).not.toHaveProperty('misconceptions');
    await assertFails(getDoc(doc(clientDb(STUDENT_1_UID), 'submission_drafts', submission1Id)));

    // Teacher opens GradeSubmissionPage, which loads the draft only the teacher can read.
    const draft1 = (
      await assertSucceeds(getDoc(doc(clientDb(TEACHER_UID), 'submission_drafts', submission1Id)))
    ).data()!;
    expect(draft1.answers['q3-free'].reasoning).toContain('F = ma');

    // Teacher adjusts Q3 to full 50/50 with a note and saves, which releases the grade.
    const release = (
      id: string,
      held: { answers: Array<{ questionId: string; score?: number; reviewFlag?: string }> },
      q3: { score: number; feedback: string },
    ) => {
      const answers = held.answers.map((ans) => {
        const rest = { ...ans };
        delete rest.reviewFlag;
        return ans.questionId === 'q3-free' ? { ...rest, ...q3 } : rest;
      });
      const earned = answers.reduce((sum, a) => sum + (a.score ?? 0), 0);
      return updateDoc(doc(clientDb(TEACHER_UID), 'submissions', id), {
        answers,
        score: earned,
        earnedPoints: earned,
        totalPoints: 100,
        totalEarnedPoints: earned,
        totalPossiblePoints: 100,
        graded: true,
        status: 'graded',
        gradedAt: new Date(),
      });
    };
    await assertSucceeds(
      release(submission1Id, sub1Held as never, {
        score: 50,
        feedback: `${draft1.answers['q3-free'].feedback}\n\nInstructor Note: Full credit awarded after reviewing attached free-body diagram PDF!`,
      })
    );
    await assertSucceeds(deleteDoc(doc(clientDb(TEACHER_UID), 'submission_drafts', submission1Id)));

    // Student 2's draft is released as the AI wrote it: Q1 0/30, Q2 20/20, Q3 45/50 = 65%.
    const sub2Held = (
      await assertSucceeds(getDoc(doc(clientDb(TEACHER_UID), 'submissions', submission2Id)))
    ).data()!;
    const draft2 = (
      await assertSucceeds(getDoc(doc(clientDb(TEACHER_UID), 'submission_drafts', submission2Id)))
    ).data()!;
    await assertSucceeds(
      release(submission2Id, sub2Held as never, {
        score: draft2.answers['q3-free'].score,
        feedback: draft2.answers['q3-free'].feedback,
      })
    );
    await assertSucceeds(deleteDoc(doc(clientDb(TEACHER_UID), 'submission_drafts', submission2Id)));
  });

  test('7. Students see their final grades, scores, and question-by-question feedback, and cannot tamper with graded submissions', async () => {
    // Student 1 queries their submissions (matching StudentGradesPage & SubmissionsPage)
    const s1SubsSnap = await assertSucceeds(
      getDocs(
        query(collection(clientDb(STUDENT_1_UID), 'submissions'), where('studentId', '==', STUDENT_1_UID))
      )
    );
    expect(s1SubsSnap.size).toBe(1);
    const s1GradedSub = s1SubsSnap.docs[0].data();
    expect(s1GradedSub.answers[2]).not.toHaveProperty('reviewFlag');
    expect(s1GradedSub.graded).toBe(true);
    expect(s1GradedSub.status).toBe('graded');
    expect(s1GradedSub.score).toBe(100);
    expect(s1GradedSub.earnedPoints).toBe(100);
    expect(s1GradedSub.totalPoints).toBe(100);
    expect(s1GradedSub.answers[2].score).toBe(50);
    expect(s1GradedSub.answers[2].feedback).toContain('Instructor Note: Full credit awarded');

    // Student 2 checks their grade (65%)
    const s2SubsSnap = await assertSucceeds(
      getDocs(
        query(collection(clientDb(STUDENT_2_UID), 'submissions'), where('studentId', '==', STUDENT_2_UID))
      )
    );
    expect(s2SubsSnap.size).toBe(1);
    const s2GradedSub = s2SubsSnap.docs[0].data();
    expect(s2GradedSub.answers[2]).not.toHaveProperty('reviewFlag');
    expect(s2GradedSub.graded).toBe(true);
    expect(s2GradedSub.score).toBe(65);
    expect(s2GradedSub.earnedPoints).toBe(65);

    // Student 1 cannot read Student 2's submission
    await assertFails(getDoc(doc(clientDb(STUDENT_1_UID), 'submissions', submission2Id)));

    // Student 2 cannot overwrite their grade directly in Firestore or via /api/submissions
    await assertFails(
      updateDoc(doc(clientDb(STUDENT_2_UID), 'submissions', submission2Id), { score: 100 })
    );
    const resubmitAttempt = await submitAssignment(
      apiReq('submissions', STUDENT_2_UID, {
        submissionId: submission2Id,
        assignmentId,
        status: 'submitted',
        answers: [
          { questionId: 'q1-mcq', answer: 'First Law' },
          { questionId: 'q2-tf', answer: 'False' },
          { questionId: 'q3-free', answer: '15 N' },
        ],
      })
    );
    // Idempotent return, preserves existing grade of 65
    expect(resubmitAttempt.status).toBe(200);
    const s2VerifySnap = await getDoc(doc(clientDb(STUDENT_2_UID), 'submissions', submission2Id));
    expect(s2VerifySnap.data()!.score).toBe(65);
  });

  test('8. Department Network collaboration: colleague teacher joins, shares Waypoints, and compiles AI student portfolio', async () => {
    // Generate an invite code linked to the teacher's organization
    const colGenRes = await teacherCode(
      apiReq(
        'auth/teacher-code',
        ADMIN_UID,
        { action: 'generate', label: 'Colleague Invite', organizationId }
      )
    );
    colleagueInviteCode = (await colGenRes.json()).code;

    // Colleague registers with the network-linked invite code
    const colRegRes = await register(
      apiReq('auth/register', COLLEAGUE_UID, {
        role: 'teacher',
        name: 'Dr. Emmy Noether',
        code: colleagueInviteCode,
      })
    );
    expect(colRegRes.status).toBe(200);

    // Colleague is in the same organization
    const colProfile = (await getDoc(doc(clientDb(COLLEAGUE_UID), 'users', COLLEAGUE_UID))).data()!;
    expect(colProfile.organizationId).toBe(organizationId);

    // Colleague can browse and fork the network-shared assignment (Waypoint)
    const networkWaypointsSnap = await assertSucceeds(
      getDocs(
        query(
          collection(clientDb(COLLEAGUE_UID), 'assignments'),
          where('visibility', '==', 'network'),
          where('organizationId', '==', organizationId)
        )
      )
    );
    expect(networkWaypointsSnap.docs.map((d) => d.id)).toContain(assignmentId);

    // Colleague can load the public template via GET /api/assignments, but not its answer key (owner only)
    const forkFetchRes = await getTeacherAssignment(
      new NextRequest(`http://localhost/api/assignments?id=${assignmentId}`, {
        headers: { Authorization: `Bearer ${COLLEAGUE_UID}` },
      })
    );
    expect(forkFetchRes.status).toBe(200);
    const forkFetched = await forkFetchRes.json();
    for (const q of forkFetched.questions) expect(q).not.toHaveProperty('correctAnswer');
    expect(forkFetched).not.toHaveProperty('rubric');

    // Forking department waypoints is free for every network now: the colleague gets their own copy,
    // with the answer key copied server-side and never returned to the browser.
    const cloneRes = await cloneAssignment(apiReq('assignments/clone', COLLEAGUE_UID, { sourceId: assignmentId }));
    expect(cloneRes.status).toBe(200);
    const cloneBody = await cloneRes.json();
    expect(Object.keys(cloneBody)).toEqual(['id']);
    const forked = (await adminDb.collection('assignments').doc(cloneBody.id).get()).data()!;
    expect(forked.teacherId).toBe(COLLEAGUE_UID);
    expect((await adminDb.collection('assignment_keys').doc(cloneBody.id).get()).exists).toBe(true);

    // A colleague can read a shared portfolio but cannot send this student's chats for processing.
    const beforePortfolioCalls = modelCalls;
    const colleagueRequest = await generatePortfolio(
      apiReq('teacher/network/portfolio', COLLEAGUE_UID, {
        teacherId: COLLEAGUE_UID,
        studentId: STUDENT_1_UID,
        organizationId,
      })
    );
    expect(colleagueRequest.status).toBe(403);
    expect(modelCalls).toBe(beforePortfolioCalls);

    // Teacher compiles an AI Learning Portfolio for Student 1 based on Raise tutor sessions
    const portfolioRes = await generatePortfolio(
      apiReq('teacher/network/portfolio', TEACHER_UID, {
        teacherId: TEACHER_UID,
        studentId: STUDENT_1_UID,
        organizationId,
      })
    );
    expect(portfolioRes.status).toBe(200);
    const portfolioData = (await portfolioRes.json()).portfolio;
    expect(portfolioData.masteryLevel).toBe('Advanced');
    expect(portfolioData.strengths).toContain('Newtonian Mechanics');

    // Both the primary teacher, the department colleague, and Student 1 can read the portfolio
    await assertSucceeds(getDoc(doc(clientDb(TEACHER_UID), 'portfolios', STUDENT_1_UID)));
    await assertSucceeds(getDoc(doc(clientDb(COLLEAGUE_UID), 'portfolios', STUDENT_1_UID)));
    await assertSucceeds(getDoc(doc(clientDb(STUDENT_1_UID), 'portfolios', STUDENT_1_UID)));

    // An outsider teacher from another school cannot access any of these records
    const outInviteRes = await teacherCode(
      apiReq('auth/teacher-code', ADMIN_UID, { action: 'generate', label: 'Outsider' })
    );
    const outCode = (await outInviteRes.json()).code;
    await register(
      apiReq('auth/register', OUTSIDER_TEACHER_UID, {
        role: 'teacher',
        name: 'Outsider Teacher',
        code: outCode,
      })
    );
    await assertFails(getDoc(doc(clientDb(OUTSIDER_TEACHER_UID), 'submissions', submission1Id)));
    await assertFails(getDoc(doc(clientDb(OUTSIDER_TEACHER_UID), 'portfolios', STUDENT_1_UID)));
    // ...and cannot fork the network's waypoints either
    const outClone = await cloneAssignment(apiReq('assignments/clone', OUTSIDER_TEACHER_UID, { sourceId: assignmentId }));
    expect(outClone.status).toBe(403);
  });

  test('9. Lifecycle cleanup: teacher removes a student from roster, and student exports & deletes account', async () => {
    // Teacher removes Student 2 and cleans up their submissions
    const cleanupRes = await cleanupStudent(
      apiReq('teacher/students/cleanup', TEACHER_UID, {
        studentId: STUDENT_2_UID,
        unlink: true,
      })
    );
    expect(cleanupRes.status).toBe(200);

    // Student 2's submission is deleted and Student 2 is unlinked from the course
    expect((await adminDb.collection('submissions').doc(submission2Id).get()).exists).toBe(false);
    const s2AfterCleanup = (await adminDb.collection('users').doc(STUDENT_2_UID).get()).data()!;
    expect(s2AfterCleanup.courseId).toBeNull();
    expect(s2AfterCleanup.teacherId).toBeNull();

    // Student 1 exports all their learning data and then deletes their account
    const exportRes = await exportAccount(apiReq('account', STUDENT_1_UID, undefined, 'GET'));
    expect(exportRes.status).toBe(200);
    const exportedCollections = await exportRes.json();
    expect(exportedCollections.map((c: { collection: string }) => c.collection)).toEqual(
      expect.arrayContaining(['submissions', 'notebooks', 'tutor_sessions', 'portfolios', 'users'])
    );

    const deleteRes = await deleteAccount(apiReq('account', STUDENT_1_UID, undefined, 'DELETE'));
    expect(deleteRes.status).toBe(200);
    expect((await adminDb.collection('users').doc(STUDENT_1_UID).get()).exists).toBe(false);
    expect((await adminDb.collection('submissions').doc(submission1Id).get()).exists).toBe(false);
  });
});
