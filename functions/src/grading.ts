import { reserveBudget, settleBudget, estimateMaximumCost } from "./metering";
import type * as firestore from "firebase-admin/firestore";
import { getFirestore } from "./lib/admin";
import { onDocumentUpdated, onDocumentCreated } from "firebase-functions/v2/firestore";
import Anthropic from "@anthropic-ai/sdk";
import { defineSecret } from "firebase-functions/params";
import { onSchedule } from "firebase-functions/v2/scheduler";
import * as logger from "firebase-functions/logger";
import { scrubPII } from "./pii";
import { gradeWithModel, GradeResult } from "./grading-schema";
import {
  GRADING_CONCURRENCY,
  GRADING_MEMORY,
  GRADING_TIMEOUT_SECONDS,
  isAutoGraded,
  processGradingWith,
  sweepStuckSubmissions,
} from "./grading-runner";
import {
  DRAFT_REVIEW_REASON,
  draftDocument,
  gradeSubmissionAnswers,
  holdAiDrafts,
  needsAi,
  type AiGrader,
  type GradableQuestion,
  type SubmittedAnswer,
} from "./grading-core";
import { recordMisconceptionEvents } from "./misconception-events";
import { DRAFTS_OFF, gradeDraftsAllowed } from "./student-ai-policy";
import { activeAiProvider, evaluateBudget } from "./budget-policy";
import { nonDefaultApCourse, type ApCourseKey } from "./misconceptions";

// Both triggers bind the same secret. No provider or credential fallback is allowed.
const anthropicApiKey = defineSecret("ANTHROPIC_API_KEY");

/** Appended to `system` on the Claude path: it has no JSON mime switch and Haiku 5.5 rejects prefill. */
export const CLAUDE_JSON_ONLY =
  "Reply with the JSON only: no code fence, no commentary before or after it.";

/**
 * Whole-call ceiling for one Claude grading call. Non-streaming, so one attempt needs the full
 * window; the SDK's per-attempt timeout sits past the deadline so the SDK never restarts a slow
 * generation, and the deadline signal (which the SDK does not retry) stops it. Fast failures (429,
 * 5xx, connection) get one retry inside the same deadline. One call therefore never outlives 60 s,
 * far inside the 540 s function timeout and the 600 s grading lease.
 */
export const CLAUDE_GRADING_DEADLINE_MS = 60_000;
const CLAUDE_ATTEMPT_TIMEOUT_MS = CLAUDE_GRADING_DEADLINE_MS + 5_000;
const CLAUDE_MAX_RETRIES = 1;

/**
 * One Claude grading call. The client is built here, never at module load, so importing this module
 * without a key cannot throw. SDK errors are rethrown with the HTTP status only: a provider error
 * body can echo the prompt, so it is never logged or surfaced.
 */
async function callClaudeGrader(systemInstruction: string, userPrompt: string, apiKey: string) {
  const anthropic = new Anthropic({
    apiKey,
    baseURL: "https://api.anthropic.com",
    fetchOptions: { redirect: "error" },
    timeout: CLAUDE_ATTEMPT_TIMEOUT_MS,
    maxRetries: CLAUDE_MAX_RETRIES,
    // Prompts carry student text: keep it out of SDK logs and tracing spans.
    logLevel: "off",
    openTelemetry: false,
  });
  try {
    return await anthropic.messages.create(
      {
        model: activeAiProvider().model,
        system: `${systemInstruction}\n\n${CLAUDE_JSON_ONLY}`,
        messages: [{ role: "user", content: userPrompt }],
        max_tokens: 1024,
        thinking: { type: "disabled" },
      },
      { signal: AbortSignal.timeout(CLAUDE_GRADING_DEADLINE_MS) },
    );
  } catch (error: unknown) {
    if (error instanceof Anthropic.APIError && typeof error.status === "number") {
      throw new Error(`Claude request failed (HTTP ${error.status})`);
    }
    if (error instanceof Anthropic.APIConnectionTimeoutError) {
      throw new Error("Claude request timed out");
    }
    if (error instanceof Anthropic.APIError) throw new Error("Claude connection failed");
    if (error instanceof Error && error.name === "TimeoutError") {
      throw new Error("Claude request timed out");
    }
    throw new Error("Claude request failed");
  }
}

async function gradeResponseAI(
  question: string,
  answer: string,
  rubric?: string,
  studentNames: string[] = [],
  organizationId: string = "",
  reference?: string,
  apCourse?: ApCourseKey,
): Promise<GradeResult> {
  try {
    if (!question || !answer) throw new Error("Grading input missing");
    if (process.env.AI_PROVIDER !== "claude") throw new Error("AI grading disabled");
    const apiKey = anthropicApiKey.value()?.trim();
    if (!apiKey || !/^[!-~]+$/.test(apiKey)) throw new Error("Claude API key missing");

    return await gradeWithModel(
      { question, answer, rubric, reference, apCourse },
      async (request) => {
        // Roster names were already masked in the inputs. Apply the remaining
        // pattern-based masking to the assembled request before transmission.
        const systemInstruction = scrubPII(request.systemInstruction);
        const userPrompt = scrubPII(request.userPrompt);
        const promptBytes = Buffer.byteLength(systemInstruction) + Buffer.byteLength(userPrompt);
        if (promptBytes > 100000) throw new Error("Submission is too long for AI grading");
        const reservation = await reserveBudget(
          getFirestore(),
          organizationId,
          "grading",
          undefined,
          estimateMaximumCost(promptBytes, 1024),
        );
        const message = await callClaudeGrader(systemInstruction, userPrompt, apiKey);
        const usage = message.usage;
        if (
          !usage ||
          !Number.isSafeInteger(usage.input_tokens) ||
          usage.input_tokens < 0 ||
          !Number.isSafeInteger(usage.output_tokens) ||
          usage.output_tokens < 0
        ) {
          throw new Error("Provider usage missing or invalid; reservation retained");
        }
        const inputTokens =
          usage.input_tokens +
          (usage.cache_creation_input_tokens ?? 0) +
          (usage.cache_read_input_tokens ?? 0);
        const outputTokens = usage.output_tokens;
        await settleBudget(getFirestore(), reservation, inputTokens, outputTokens);
        // A refusal or truncated reply incurs usage but must never produce a grade.
        if (message.stop_reason !== "end_turn") throw new Error("Incomplete grading response");
        return {
          text: (message.content || []).map((b) => (b.type === "text" ? b.text : "")).join(""),
          usage: { inputTokens, outputTokens },
        };
      },
      {
        scrub: (text) => scrubPII(text, studentNames),
        defaultFeedback: "Submission received and pending final review.",
      },
    );
  } catch (error: unknown) {
    logger.error("Error in gradeResponseAI", {
      error: error instanceof Error ? error.message : String(error),
    });
    throw new Error("AI grading unavailable; manual review required");
  }
}

/**
 * MAIN GRADING PROCESSOR
 */
async function gradeSubmission(submissionId: string, submissionData: firestore.DocumentData) {
  const db = getFirestore();
  const assignmentId = submissionData.assignmentId;
  const studentId = submissionData.studentId;

  const assignmentSnap = await db.collection("assignments").doc(assignmentId).get();
  if (!assignmentSnap.exists) return;
  const assignmentData = assignmentSnap.data();
  if (!isAutoGraded(assignmentData)) return;

  const key = (await db.collection("assignment_keys").doc(assignmentId).get()).data();
  const questions = ((assignmentData?.questions || []) as GradableQuestion[]).map((q) => ({
    ...q,
    correctAnswer: key?.answers?.[q.id] ?? q.correctAnswer,
    distractors: key?.distractors?.[q.id],
  }));
  const answers: SubmittedAnswer[] = submissionData?.answers || [];
  const globalRubric = key?.rubric || assignmentData?.rubric || "";

  // Only written answers and some unparseable numeric answers can need a model.
  // Keep deterministic scores even if drafting is disabled or cannot be authorized.
  let unavailableReason = DRAFTS_OFF;
  let aiGrader: AiGrader | undefined;
  if (needsAi(questions, answers)) {
    const studentData = (await db.collection("users").doc(studentId).get()).data();
    const allowed = await gradeDraftsAllowed(studentData, assignmentData, async (id) =>
      (await db.collection("courses").doc(id).get()).data(),
    );
    if (allowed) {
      unavailableReason = "AI budget unavailable";
      let organizationId = studentData?.organizationId;
      if (!organizationId && studentData?.role === "student" && studentData?.teacherId) {
        const teacherDoc = await db.collection("users").doc(studentData.teacherId).get();
        organizationId = teacherDoc.data()?.organizationId;
      }
      const org = organizationId
        ? (await db.collection("organizations").doc(organizationId).get()).data()
        : undefined;
      // The network's credit (free monthly allowance, bonus, paid) and its optional monthly cap. Each
      // call is still reserved and settled by gradeResponseAI; this only avoids starting without any.
      const budgetOk = evaluateBudget(org, null, "grading").allowed;
      if (!organizationId)
        logger.error("No organization found for grading budget", { submissionId });
      if (budgetOk && organizationId) {
        const studentNames = await rosterNames(db, studentData, submissionId);
        if (studentNames)
          aiGrader = (input) =>
            gradeResponseAI(
              input.question,
              input.answer,
              input.rubric,
              studentNames,
              organizationId,
              input.reference,
              input.apCourse,
            );
        else unavailableReason = "Student name masking unavailable. Review the answers manually.";
      }
    }
  }

  const options = {
    globalRubric,
    apCourse: nonDefaultApCourse(assignmentData?.apCourse),
    concurrency: GRADING_CONCURRENCY,
    defaultFeedback: "Submission received and pending final review.",
  };
  // The grading core waits for outstanding requests before it rejects. Discard any
  // partial drafts and keep the local answer-key results without retrying a model.
  let result: Awaited<ReturnType<typeof gradeSubmissionAnswers>>;
  try {
    result = await gradeSubmissionAnswers(questions, answers, { ...options, aiGrader });
  } catch (error) {
    if (!aiGrader) throw error;
    result = await gradeSubmissionAnswers(questions, answers, options);
  }

  const recordEvents = (final: boolean) =>
    recordMisconceptionEvents(
      db,
      {
        submissionId,
        studentId,
        assignmentId,
        assignment: assignmentData,
        answers: result.answers,
        final,
      },
      (error) =>
        logger.error("Failed to record misconception events", {
          submissionId,
          error: error instanceof Error ? error.message : String(error),
        }),
    );

  // Anything the AI scored is a draft: it waits in submission_drafts (teacher-only) and the
  // submission, which the student can read, holds nothing from the AI until the teacher saves.
  const hold = holdAiDrafts(result.answers);
  if (hold.held > 0 || result.reviewReasons.length > 0) {
    if (Object.keys(hold.drafts).length > 0) {
      await db
        .collection("submission_drafts")
        .doc(submissionId)
        .set(draftDocument({ assignmentId, studentId }, hold.drafts));
    }
    const reason =
      result.reviewReasons.length === 0
        ? DRAFT_REVIEW_REASON
        : aiGrader || !result.reviewReasons.every((r) => r.startsWith("AI grading unavailable"))
          ? result.reviewReasons[0]
          : unavailableReason;
    await db.collection("submissions").doc(submissionId).update({
      answers: hold.answers,
      earnedPoints: hold.earnedPoints,
      totalPoints: result.totalPoints,
      graded: false,
      status: "pending_review",
      gradingError: reason,
    });
    await recordEvents(false);
    logger.info("Submission waits for the teacher", {
      submissionId,
      heldAnswers: hold.held,
      drafts: Object.keys(hold.drafts).length,
      flaggedAnswers: result.reviewReasons.length,
    });
    return;
  }

  await db.collection("submissions").doc(submissionId).update({
    score: result.score,
    totalPoints: result.totalPoints,
    earnedPoints: result.earnedPoints,
    answers: result.answers,
    graded: true,
    status: "graded",
    gradedAt: new Date(),
  });

  await recordEvents(true);
  logger.info("Successfully graded submission", { submissionId, aiCalls: result.aiCalls });
}

async function rosterNames(
  db: firestore.Firestore,
  studentData: firestore.DocumentData | undefined,
  submissionId: string,
): Promise<string[] | undefined> {
  const names: string[] = [];
  try {
    const teacherId = studentData?.teacherId;
    if (teacherId) {
      const studentsSnapshot = await db
        .collection("users")
        .where("teacherId", "==", teacherId)
        .where("role", "==", "student")
        .get();
      names.push(
        ...studentsSnapshot.docs
          .map((doc) => doc.data().displayName || doc.data().name)
          .filter(Boolean),
      );
    }
    const currentName = studentData?.displayName || studentData?.name;
    if (currentName && !names.includes(currentName)) names.push(currentName);
  } catch (e) {
    logger.error("Error resolving student names", {
      submissionId,
      error: e instanceof Error ? e.message : String(e),
    });
    return undefined;
  }
  return names;
}

/**
 * FIRESTORE TRIGGERS
 */
let loggedProvider: "claude" | "disabled" | undefined;

/**
 * Logs the grading provider on an instance's first grading and whenever it changes, so a split
 * between Vercel's AI_PROVIDER and this function's (docs/anthropic-release.md) shows
 * up in the function logs instead of going unnoticed.
 */
function logGradingProvider() {
  const provider = process.env.AI_PROVIDER === "claude" ? "claude" : "disabled";
  if (provider === loggedProvider) return;
  loggedProvider = provider;
  logger.info("Grading AI provider", { provider });
}

async function processGrading(submissionId: string) {
  logGradingProvider();
  await processGradingWith(getFirestore(), submissionId, gradeSubmission);
}

export const onSubmissionCreated = onDocumentCreated(
  {
    document: "submissions/{submissionId}",
    secrets: [anthropicApiKey],
    timeoutSeconds: GRADING_TIMEOUT_SECONDS,
    memory: GRADING_MEMORY,
  },
  async (event) => {
    const submissionData = event.data?.data();
    if (submissionData && submissionData.status === "submitted" && !submissionData.graded) {
      await processGrading(event.params.submissionId);
    }
  },
);

export const onSubmissionUpdated = onDocumentUpdated(
  {
    document: "submissions/{submissionId}",
    secrets: [anthropicApiKey],
    timeoutSeconds: GRADING_TIMEOUT_SECONDS,
    memory: GRADING_MEMORY,
  },
  async (event) => {
    const beforeData = event.data?.before.data();
    const afterData = event.data?.after.data();

    if (
      afterData &&
      afterData.status === "submitted" &&
      beforeData?.status !== "submitted" &&
      !afterData.graded
    ) {
      await processGrading(event.params.submissionId);
    }
  },
);

/**
 * Safety net: a platform timeout or crash skips the trigger's catch block, so periodically move
 * AI submissions stuck in `submitted` to `pending_review` for teacher attention.
 */
export const sweepStuckGrading = onSchedule(
  {
    schedule: "every 15 minutes",
    timeoutSeconds: 120,
    memory: "256MiB",
  },
  async () => {
    await sweepStuckSubmissions(getFirestore());
  },
);
