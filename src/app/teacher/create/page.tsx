"use client";
import { RouteLoading } from "@/components/route-loading";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { celebrateFirst } from "@/lib/first-time";
import { invalidateTeacherAssignments } from "@/lib/teacher-portal-cache";

import { useState, useEffect, useRef, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { doc, runTransaction } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/auth-context";
import { useSelectedClass } from "@/contexts/selected-class-context";
import { useUnsavedGuard } from "@/hooks/use-unsaved-guard";
import { validateQuestionAnswers } from "@/lib/assignment-validation";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { Settings2 } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { ArrowLeftIcon as AnimatedArrowLeft } from "@animateicons/react/lucide/arrow-left-icon";
import { ChevronDownIcon as AnimatedChevronDown } from "@animateicons/react/lucide/chevron-down-icon";
import { EyeIcon as AnimatedEye } from "@animateicons/react/lucide/eye-icon";
import { toast } from "@/lib/toast";
import { TeacherPageHeader } from "@/components/teacher/workspace";
import { SmartDateTimePicker } from "@/components/ui/smart-datetime-picker";
import { QuestionsEditor } from "@/components/teacher/assignment-editor/questions-editor";
import { QuestionSources } from "@/components/teacher/assignment-editor/question-sources";
import { SettingsFields } from "@/components/teacher/assignment-editor/settings-fields";
import { StudentPreviewContent } from "@/components/teacher/assignment-editor/student-preview";
import {
  isDraftCopy,
  settingsForClass,
  settingsFrom,
  getAssignmentPoints,
  summarisePoints,
  toEditorQuestion,
  type AssignmentSettingsValue,
  type Question,
  type RawQuestion,
} from "@/components/teacher/assignment-editor/types";

function AdvancedSettings({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <button
        type="button"
        className="flex w-full cursor-pointer items-center gap-3 px-4 py-4 text-left hover:bg-muted/50 focus-visible:outline-ring focus-visible:outline-offset-[-2px] sm:px-6"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
      >
        <Settings2 className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
        <span className="flex-1 space-y-1">
          <span className="block text-sm font-semibold">Advanced settings</span>
          <span className="block text-sm text-muted-foreground">
            Time limits, student tools, and sharing
          </span>
        </span>
        <ClickIcon
          icon={AnimatedChevronDown}
          className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {open && <div className="divide-y border-t px-4 sm:px-6">{children}</div>}
    </div>
  );
}

interface CourseItem {
  id: string;
  name?: string;
  code?: string;
  assignmentDefaults?: unknown;
  /** Whether Raise is on for the class's students. */
  studentAi?: boolean;
}

export default function CreateAssignmentPage() {
  return (
    <Suspense
      fallback={<RouteLoading layout="editor" label="Loading assignment editor…" heading />}
    >
      <CreateAssignmentRoute />
    </Suspense>
  );
}

function CreateAssignmentRoute() {
  const searchParams = useSearchParams();
  const forkCopyId = searchParams?.get("fork") === "true" ? searchParams.get("copy") : null;
  const initialCourseId = searchParams?.get("courseId") ?? null;
  return (
    <CreateAssignmentForm
      key={JSON.stringify([forkCopyId, initialCourseId])}
      forkCopyId={forkCopyId}
      initialCourseId={initialCourseId}
    />
  );
}

function CreateAssignmentForm({
  forkCopyId,
  initialCourseId,
}: {
  forkCopyId: string | null;
  initialCourseId: string | null;
}) {
  const router = useRouter();
  const { user, profile } = useAuth();
  const {
    classes,
    classesError,
    refreshClasses,
    classId: selectedClassId,
  } = useSelectedClass({ allowAll: true, mirror: false });
  // A paper class is worksheets only: it cannot take an online assignment, so it is not offered.
  const courses: CourseItem[] = (classes ?? []).filter((c) => !c.onPaper);
  const [chosenCourseId, setChosenCourseId] = useState("");
  const selectedCourse = chosenCourseId
    ? courses.find((course) => course.id === chosenCourseId)
    : (courses.find((course) => course.id === initialCourseId) ??
      courses.find((course) => course.id === selectedClassId));
  const selectedCourseId = selectedCourse?.id ?? "";
  // Hints can be allowed only where Raise is on for the chosen class.
  const raiseOn = selectedCourse?.studentAi === true;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState<Date | undefined>(undefined);
  // A remembered class and a class linked from Course both apply their defaults as they load.
  // A background refresh must not overwrite an edited setting or a copied assignment.
  const [editedSettings, setSettings] = useState<AssignmentSettingsValue>();
  const settings = editedSettings ?? settingsForClass(selectedCourse?.assignmentDefaults);
  const draft = useRef<{ id: string; settings: AssignmentSettingsValue } | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);

  const [assignmentPoints, setAssignmentPoints] = useState(100);
  const [customPoints, setCustomPoints] = useState(false);
  const [loading, setLoading] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Forks are copied server-side by POST /api/assignments/clone (answer key included); the copy is
  // the teacher's own, so GET /api/assignments returns it with its answers.
  const [loadingCopy, setLoadingCopy] = useState(!!forkCopyId);
  useEffect(() => {
    if (!forkCopyId || !user || !loadingCopy) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await authenticatedFetch(
          `/api/assignments?id=${encodeURIComponent(forkCopyId)}`,
        );
        if (!res.ok) throw new Error("Unable to load the copy");
        const assignment = await res.json();
        if (cancelled) return;
        if (!isDraftCopy(assignment, user.uid)) throw new Error("This copy is no longer a draft");
        setTitle(assignment.title || "");
        setDescription(assignment.description || "");
        // Every setting comes with the copy (time limit, lockdown, tools, grading); sharing starts private.
        const copied = { ...settingsFrom(assignment), visibility: "private" as const };
        draft.current = { id: forkCopyId, settings: copied };
        setSettings(copied);
        if (assignment.questions?.length) {
          const copiedQuestions = assignment.questions.map((question: RawQuestion) =>
            toEditorQuestion(question),
          );
          setQuestions(copiedQuestions);
          setAssignmentPoints(assignment.totalPoints ?? getAssignmentPoints(copiedQuestions));
          setCustomPoints(true);
        }
        toast.success("Ready to edit. Choose a class to assign it.");
      } catch (e) {
        console.error("Error loading forked assignment", e);
        if (!cancelled) toast.error("Could not load that assignment.");
      } finally {
        if (!cancelled) setLoadingCopy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [forkCopyId, user, loadingCopy]);

  // Leaving with a title or questions typed asks first (not after a successful create).
  const [created, setCreated] = useState(false);
  const { guardDialog } = useUnsavedGuard(
    !created &&
      (title.trim() !== "" ||
        questions.length > 0 ||
        description.trim() !== "" ||
        !!dueDate ||
        !!editedSettings ||
        assignmentPoints !== 100),
  );

  const summary = summarisePoints(questions, assignmentPoints, customPoints);
  const { validTotal, scoredQuestions, pointsError } = summary;
  const { timeLimit } = settings;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) {
      toast.error("Please select a class for this assignment.");
      return;
    }
    if (questions.length === 0 || pointsError) {
      toast.error(pointsError || "Add at least one question before creating the assignment.");
      return;
    }
    if (timeLimit !== "" && timeLimit < 0) {
      toast.error("Enter a time limit of 0 or more minutes in Advanced settings.");
      return;
    }

    // Validate that every question has a correct answer specified
    const validation = validateQuestionAnswers(questions);
    if (!validation.valid) {
      toast.error(validation.error || "Please select a correct answer.");
      if (validation.questionIndex !== undefined) {
        const qId = questions[validation.questionIndex]?.id;
        if (qId)
          document
            .getElementById(`question-${qId}`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      return;
    }
    setLoading(true);
    try {
      // 1. Create assignment
      const createResponse = await authenticatedFetch("/api/assignments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          title,
          description,
          topic: settings.topic,
          apCourse: settings.apUnit ? settings.apCourse : null,
          apUnit: settings.apUnit,
          apTopics: settings.apUnit ? settings.apTopics : [],
          teacherId: user?.uid,
          organizationId: profile?.organizationId || null,
          visibility: settings.visibility,
          courseId: selectedCourseId,
          dueDate: dueDate ?? null,
          timeLimit: timeLimit === "" ? null : Number(timeLimit),
          gradingType: settings.gradingType,
          requireWorkSubmission: settings.requireWorkSubmission,
          enableTabDetection: settings.enableTabDetection,
          lockdownMode: settings.lockdownMode,
          allowAIHelp: settings.allowAIHelp && raiseOn,
          allowCalculator: settings.allowCalculator,
          ...(settings.readFirst && settings.apUnit ? { readFirst: true } : {}),
          totalPoints: assignmentPoints,
          questions: scoredQuestions,
          createdAt: new Date(),
          type: "standard",
          googleFormLink: null,
          rubric: null,
        }),
      });

      if (!createResponse.ok)
        throw new Error((await createResponse.json()).error || "Could not create assignment");

      // A fork was first copied server-side (with its answer key) so the editor could load it; the
      // assignment just created replaces that draft copy, so remove it instead of leaving a duplicate.
      if (forkCopyId && draft.current?.id === forkCopyId && user) {
        // The copy may have been assigned in another tab since the editor loaded.
        const ref = doc(db, "assignments", forkCopyId);
        await runTransaction(db, async (transaction) => {
          const copy = await transaction.get(ref);
          if (isDraftCopy(copy.data(), user.uid)) transaction.delete(ref);
        }).catch((error) => console.error("Could not remove the draft copy", error));
      }

      // The email notifications to students are now automatically handled in the background
      // by the Firebase Cloud Function 'onAssignmentCreated'.

      invalidateTeacherAssignments(user?.uid);
      setCreated(true);
      const { id } = await createResponse.json();
      toast.success("Assignment created");
      if (user) celebrateFirst("assignments", user.uid, `first-assignment:${user.uid}`);
      router.push(
        typeof id === "string"
          ? `/teacher/assignment-view?id=${encodeURIComponent(id)}`
          : "/teacher/assignments",
      );
    } catch (error) {
      console.error("Error creating assignment:", error);
      toast.error("Couldn’t create the assignment. Your changes are still here. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (loadingCopy) return <RouteLoading layout="editor" label="Loading assignment copy…" heading />;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href="/teacher/assignments"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ClickIcon icon={AnimatedArrowLeft} className="size-4" />
        Assignments
      </Link>
      <TeacherPageHeader title="New assignment" />

      <Dialog open={isPreviewOpen} onOpenChange={setIsPreviewOpen}>
        <form onSubmit={handleSubmit} className="space-y-6">
          <Card className="gap-5">
            <CardHeader className="px-4 sm:px-6">
              <h2 className="font-semibold">Assignment details</h2>
            </CardHeader>
            <CardContent className="space-y-5 px-4 sm:px-6">
              <div className="space-y-2">
                <Label htmlFor="title">Assignment title</Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Unit 1 review"
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem] lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_8rem]">
                <div className="space-y-2 sm:col-span-2 lg:col-span-1">
                  <Label htmlFor="course">Class</Label>
                  <Select
                    value={selectedCourseId}
                    onValueChange={(value) => {
                      const course = courses.find((item) => item.id === value);
                      // Radix's hidden form select can emit "" while the class options load.
                      // Only a real class change should replace defaults or mark the form edited.
                      if (!course || course.id === selectedCourseId) return;
                      setChosenCourseId(course.id);
                      setSettings(
                        settingsForClass(
                          course.assignmentDefaults,
                          settings,
                          draft.current?.settings,
                        ),
                      );
                    }}
                    disabled={!classes}
                    required
                  >
                    <SelectTrigger id="course" className="w-full">
                      <SelectValue
                        placeholder={
                          classes
                            ? "Choose a class"
                            : classesError
                              ? "Classes unavailable"
                              : "Loading classes…"
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {courses.length === 0 ? (
                        <SelectItem value="none" disabled>
                          No classes found
                        </SelectItem>
                      ) : (
                        courses.map((course) => (
                          <SelectItem key={course.id} value={course.id}>
                            {course.name} ({course.code})
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  {!classes && classesError && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void refreshClasses().catch(() => {})}
                    >
                      Retry loading classes
                    </Button>
                  )}
                </div>
                <SmartDateTimePicker
                  value={dueDate?.toISOString()}
                  onChange={setDueDate}
                  label="Due date"
                  placeholder="e.g. Friday at 5 pm"
                />
                <div className="space-y-2">
                  <Label htmlFor="assignment-points">Total points</Label>
                  <Input
                    id="assignment-points"
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={assignmentPoints || ""}
                    onChange={(event) => setAssignmentPoints(event.target.valueAsNumber || 0)}
                    aria-invalid={!validTotal}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">
                  Student instructions{" "}
                  <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="What should students know before they start?"
                  rows={2}
                />
              </div>
            </CardContent>
          </Card>

          <Card className="gap-5">
            <CardHeader className="flex flex-wrap items-start justify-between gap-3 px-4 sm:px-6">
              <div>
                <h2 className="font-semibold">Questions</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Write your own, generate them, or import text.
                </p>
              </div>
              <QuestionSources
                userId={user?.uid}
                onAdd={(added) => setQuestions((current) => [...current, ...added])}
              />
            </CardHeader>
            <CardContent className="space-y-4 px-4 sm:px-6">
              <QuestionsEditor
                questions={questions}
                setQuestions={setQuestions}
                summary={summary}
                assignmentPoints={assignmentPoints}
                customPoints={customPoints}
                setCustomPoints={setCustomPoints}
                rubricTopic={title}
                userId={user?.uid}
              />
            </CardContent>
          </Card>

          <AdvancedSettings>
            <SettingsFields
              value={settings}
              onChange={setSettings}
              hasNetwork={!!profile?.organizationId}
              raiseOn={raiseOn}
            />
          </AdvancedSettings>

          <div className="z-10 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-background p-3 shadow-sm sm:sticky sm:bottom-20 sm:px-4">
            <p className="text-sm text-muted-foreground">
              {questions.length} {questions.length === 1 ? "question" : "questions"}
              {validTotal && (
                <>
                  {" "}
                  <span aria-hidden="true">·</span> {assignmentPoints}{" "}
                  {assignmentPoints === 1 ? "point" : "points"}
                </>
              )}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <DialogTrigger asChild>
                <Button type="button" variant="outline">
                  <ClickIcon icon={AnimatedEye} /> Preview
                </Button>
              </DialogTrigger>
              <StatefulButton
                type="submit"
                disabled={loading}
                state={busyState(loading)}
                loadingText="Creating…"
              >
                Create assignment
              </StatefulButton>
            </div>
          </div>
        </form>

        <StudentPreviewContent
          title={title}
          description={description}
          dueDate={dueDate}
          totalPoints={validTotal ? assignmentPoints : 0}
          timeLimit={timeLimit}
          questions={scoredQuestions}
          onClose={() => setIsPreviewOpen(false)}
        />
      </Dialog>
      {guardDialog}
    </div>
  );
}
