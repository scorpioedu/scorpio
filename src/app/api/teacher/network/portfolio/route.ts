import { withAuthorizedRequest, type AuthorizedContext } from "@/lib/auth-verify";
import { errorResponse } from "@/lib/api-errors";
import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminFieldWithValue } from "@/lib/firebase-admin";
import { generateStudentPortfolio } from "@/lib/ai/network";
import { checkBudget, recordUsage } from "@/lib/usage-limit";
import { parseJsonBody } from "@/lib/api-schema";
import { studentAiAllowed } from "@/lib/student-ai-server";
import { portfolioBody } from "@/lib/schemas/api-bodies";

async function handlePost(req: NextRequest, { requestId }: AuthorizedContext) {
  try {
    const parsed = await parseJsonBody(req, portfolioBody, { message: "Missing required fields" });
    if (!parsed.ok) return parsed.response;
    const { teacherId, studentId, organizationId } = parsed.data;

    if (!adminDb) {
      return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
    }

    // 1. Verify Teacher and Organization
    const teacherDoc = await adminDb.collection("users").doc(teacherId).get();
    if (!teacherDoc.exists || teacherDoc.data()?.role !== "teacher") {
      return NextResponse.json({ error: "Unauthorized: Invalid teacher profile" }, { status: 403 });
    }

    if (teacherDoc.data()?.organizationId !== organizationId) {
      return NextResponse.json({ error: "Unauthorized: Teacher not in network" }, { status: 403 });
    }

    // 2. Fetch Student Name and Verification
    const studentDoc = await adminDb.collection("users").doc(studentId).get();
    if (!studentDoc.exists || studentDoc.data()?.role !== "student") {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }
    const studentData = studentDoc.data()!;
    if (studentData.teacherId !== teacherId || !(await studentAiAllowed(studentData))) {
      return NextResponse.json(
        { error: "Summaries require Raise in a class you teach." },
        { status: 403 },
      );
    }
    const budgetCheck = await checkBudget(organizationId, "portfolio");
    if (!budgetCheck.allowed) {
      return NextResponse.json({ error: budgetCheck.error }, { status: 403 });
    }
    const studentName = studentData.displayName || studentData.name || "Unknown Student";

    // Build chat history from past sessions
    // Realistically, we fetch the last X sessions (e.g. max 5 recent sessions to save tokens)
    const sessionsSnapshot = await adminDb
      .collection("tutor_sessions")
      .where("studentId", "==", studentId)
      .orderBy("updatedAt", "desc")
      .limit(5)
      .get();

    let allChatHistory: { role: "user" | "assistant"; content: string }[] = [];

    // We want chronological order inside the prompt, so reverse the sessions to have oldest of the recent 5 first
    const sessions = sessionsSnapshot.docs.reverse();

    // Client-written createdAt and updatedAt are not evidence of class membership.
    // Firestore createTime is immutable. A renamed or resumed chat from a previous
    // enrollment must never feed the new teacher's summary.
    const joinedAt = studentData.joinedClassAt?.toMillis?.();
    for (const sessionDoc of sessions) {
      if (!Number.isFinite(joinedAt) || !(sessionDoc.createTime.toMillis() > joinedAt)) continue;
      const messages: { role: string; content: string }[] = sessionDoc.data().messages || [];
      const formattedMessages = messages.map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      }));
      allChatHistory = allChatHistory.concat(formattedMessages);
    }

    if (!allChatHistory.length) {
      return NextResponse.json(
        { error: "No recent Raise chats from this class are available to summarize." },
        { status: 409 },
      );
    }

    // 3. Generate Portfolio
    // Limit total messages to top ~50 most recent from those 5 sessions if it's too large, but 5 sessions is usually okay.
    if (allChatHistory.length > 50) {
      allChatHistory = allChatHistory.slice(-50); // Keep only last 50 messages to save context limit
    }

    const result = await generateStudentPortfolio(studentName, allChatHistory);
    const portfolio = result.portfolio;
    const usage = result.usage;

    // 3.1 Record Usage
    if (usage) {
      await recordUsage(
        organizationId,
        "portfolio",
        usage.inputTokens,
        usage.outputTokens,
        teacherId, // Recorded against the teacher who initiated the generation
      );
    }

    const portfolioData = {
      studentId,
      organizationId,
      teacherId,
      lastUpdated: adminFieldWithValue.serverTimestamp(),
      strengths: portfolio.strengths,
      weaknesses: portfolio.weaknesses,
      masteryLevel: portfolio.masteryLevel,
      aiSummary: portfolio.aiSummary,
    };

    // 4. Save to Firestore portfolios collection
    await adminDb.collection("portfolios").doc(studentId).set(portfolioData, { merge: true });

    return NextResponse.json({
      success: true,
      portfolio: {
        ...portfolioData,
        lastUpdated: new Date(), // Send client-friendly date format
      },
    });
  } catch (error: unknown) {
    return errorResponse(error, "portfolio", requestId);
  }
}

export const POST = withAuthorizedRequest(handlePost, {
  identityField: "teacherId",
  teacher: true,
  resource: "portfolio",
  rateLimit: "portfolio",
});
