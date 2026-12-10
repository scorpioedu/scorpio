"use client";

// What students will see: instructions, questions and points (no answers). Each problem is drawn
// with the same stem and choice components as the student assignment page, so math, diagrams and
// choices look exactly as they will there. Choices can be clicked to try them; nothing is saved.
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ChoiceList, QuestionStem } from "@/components/student/question-parts";
import type { Question } from "./types";

export function StudentPreviewContent({
  title,
  description,
  dueDate,
  totalPoints,
  timeLimit,
  questions,
  onClose,
  subtitle = "Review the instructions, questions, and points before creating the assignment.",
}: {
  title: string;
  description: string;
  dueDate: Date | null | undefined;
  totalPoints: number;
  timeLimit: number | "";
  questions: Question[];
  onClose: () => void;
  subtitle?: string;
}) {
  return (
    <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>Student preview</DialogTitle>
        <DialogDescription>{subtitle}</DialogDescription>
      </DialogHeader>

      <div className="space-y-6 py-2">
        <header className="space-y-3">
          <h2 className="break-words text-2xl font-semibold tracking-tight">
            {title || "Untitled Assignment"}
          </h2>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {description || "No description provided."}
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            {[
              dueDate
                ? `Due ${dueDate.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}`
                : "No due date",
              `${questions.length} ${questions.length === 1 ? "question" : "questions"}`,
              totalPoints > 0 && `${totalPoints} points`,
              timeLimit && `${timeLimit} minute limit`,
            ]
              .filter(Boolean)
              .map((part, i) => (
                <span key={i} className="flex items-center gap-2">
                  {i > 0 && <span aria-hidden>·</span>}
                  {part}
                </span>
              ))}
          </p>
        </header>

        <div className="space-y-6">
          {questions.length === 0 ? (
            <div className="py-20 text-center border-2 border-dashed rounded-xl">
              <p className="text-muted-foreground italic">No questions added yet.</p>
            </div>
          ) : (
            <ol className="space-y-4">
              {questions.map((question, index) => (
                <PreviewQuestion key={question.id} question={question} index={index} />
              ))}
            </ol>
          )}
        </div>
      </div>

      <DialogFooter className="sticky bottom-0 bg-background pt-4 border-t">
        <Button onClick={onClose} variant="default" className="w-full sm:w-auto">
          Close preview
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function PreviewQuestion({ question, index }: { question: Question; index: number }) {
  const [picked, setPicked] = useState("");
  const isChoice =
    (question.type === "multiple-choice" && !!question.options?.length) ||
    question.type === "true-false";
  return (
    <li className="rounded-2xl border border-border bg-card">
      <div className="flex items-center gap-2 px-4 pt-4 text-sm font-medium sm:px-6 sm:pt-5">
        <span className="grid size-6 place-items-center rounded-full bg-muted text-xs tabular-nums">
          {index + 1}
        </span>
        <span className="sr-only">Question {index + 1}</span>
        <span className="text-xs font-normal text-muted-foreground">{question.points} points</span>
      </div>
      <div className="space-y-5 px-4 pb-5 pt-3 sm:px-6 sm:pb-6">
        <QuestionStem>{question.text || "*No question text entered.*"}</QuestionStem>
        {isChoice ? (
          <ChoiceList
            name={`preview-${question.id}`}
            label={`Choices for question ${index + 1}`}
            options={
              question.type === "true-false"
                ? ["True", "False"]
                : (question.options ?? []).map((o, i) => o || `Option ${i + 1}`)
            }
            value={picked}
            onChange={setPicked}
          />
        ) : (
          <div className="rounded-lg border border-dashed border-border px-4 py-3 text-sm text-muted-foreground">
            {question.type === "numeric"
              ? "Students enter a number with its unit, like 12.5 m/s."
              : `Students write a ${question.type === "short-answer" ? "short" : "longer"} answer.`}
          </div>
        )}
      </div>
    </li>
  );
}
