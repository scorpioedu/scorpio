"use client";

import { useState, useSyncExternalStore } from "react";
import { AccountHeading, AuthSplit } from "@/components/landing/auth-split";
import { Button } from "@/components/ui/button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { Checkbox } from "@/components/ui/checkbox";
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
import Link from "next/link";
import { CheckCircle2, ChevronDown } from "lucide-react";

const ROLES = [
  { value: "high_school_teacher", label: "Physics teacher" },
  { value: "department_head", label: "Science department head" },
  { value: "other_teacher", label: "Other teacher" },
  { value: "dean", label: "School administrator" },
  { value: "other", label: "Other" },
];

const COURSES = [
  "AP Physics 1",
  "AP Physics 2",
  "AP Physics C: Mechanics",
  "AP Physics C: E&M",
  "Other physics",
];

const noSubscribe = () => () => {};

export default function RequestAccessPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [institution, setInstitution] = useState("");
  const [role, setRole] = useState("");
  const [courses, setCourses] = useState<string[]>([]);
  // "Apply for a pilot" links here with ?pilot=1. Read on the client only so the page stays static;
  // the visitor's own tick or untick wins over the link.
  const pilotFromLink = useSyncExternalStore(
    noSubscribe,
    () => new URLSearchParams(window.location.search).get("pilot") === "1",
    () => false,
  );
  const [pilotChoice, setPilotChoice] = useState<boolean | null>(null);
  const pilotInterest = pilotChoice ?? pilotFromLink;
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const toggleCourse = (course: string, on: boolean) =>
    setCourses((prev) => (on ? [...prev, course] : prev.filter((c) => c !== course)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    if (!name || !email || !institution || !role) {
      setError("Please fill in your name, school email, school and role.");
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setError("Please enter a valid email address.");
      return;
    }

    setLoading(true);
    setError("");

    let res: Response;
    try {
      res = await fetch("/api/auth/request-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          institution,
          role,
          message,
          courses,
          pilotInterest,
          // From a colleague's invite link; read here, not during render, so the page stays static.
          ref: new URLSearchParams(window.location.search).get("ref") || undefined,
        }),
      });
    } catch {
      setError("Unable to reach the server. Please check your internet connection and try again.");
      setLoading(false);
      return;
    }

    try {
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Something went wrong. Please try again.");
        return;
      }
      setSubmitted(true);
    } catch {
      // Server returned a non-JSON response (e.g. a crash page)
      setError(
        res.ok
          ? "Unexpected server response. Please try again."
          : `Server error (${res.status}). Please try again later.`,
      );
    } finally {
      setLoading(false);
    }
  };

  if (submitted) {
    return (
      <AuthSplit>
        <div role="status">
          <CheckCircle2 aria-hidden="true" className="mb-5 size-9 text-primary" />
          <AccountHeading>Request received.</AccountHeading>
          <p className="text-sm leading-relaxed text-muted-foreground">
            We’ll email <strong className="break-all font-medium text-foreground">{email}</strong>{" "}
            within 1–2 business days. Check your spam folder if the confirmation doesn’t arrive.
          </p>
        </div>
        <div className="mt-6 grid gap-3">
          <Button asChild className="h-10">
            <Link href="/lessons">Browse free lessons</Link>
          </Button>
          <Button asChild variant="outline" className="h-10">
            <Link href="/">Return home</Link>
          </Button>
        </div>
      </AuthSplit>
    );
  }

  return (
    <AuthSplit wide>
      <AccountHeading description="We’ll email your free access code within 1–2 business days.">
        Request teacher access.
      </AccountHeading>
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="req-name">Full name</Label>
            <Input
              id="req-name"
              autoComplete="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="h-10"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="req-email">School email</Label>
            <Input
              id="req-email"
              type="email"
              autoComplete="email"
              placeholder="teacher@school.edu"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="h-10"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="req-institution">School</Label>
            <Input
              id="req-institution"
              autoComplete="organization"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              required
              className="h-10"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="req-role">Role</Label>
            <Select value={role} onValueChange={setRole} required>
              <SelectTrigger id="req-role" className="w-full data-[size=default]:h-10">
                <SelectValue placeholder="Select your role" />
              </SelectTrigger>
              <SelectContent>
                {ROLES.map((r) => (
                  <SelectItem key={r.value} value={r.value}>
                    {r.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex items-start gap-3">
          <Checkbox
            id="req-pilot"
            checked={pilotInterest}
            onCheckedChange={(v) => setPilotChoice(v === true)}
            className="mt-0.5"
          />
          <Label
            htmlFor="req-pilot"
            className="cursor-pointer flex-col items-start gap-1 leading-snug"
          >
            I’d like to try Scorpio with my department
            <span className="text-xs font-normal text-muted-foreground">
              We’ll help you set up a one-unit pilot.
            </span>
          </Label>
        </div>
        <details className="group">
          <summary className="flex cursor-pointer list-none items-center gap-2 py-1 text-sm font-medium text-muted-foreground hover:text-foreground [&::-webkit-details-marker]:hidden">
            <ChevronDown
              size={16}
              aria-hidden="true"
              className="motion-safe:transition-transform group-open:rotate-180"
            />
            Courses and notes (optional)
          </summary>
          <div className="mt-4 space-y-4">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Courses you teach</legend>
              <div className="flex flex-wrap gap-2">
                {COURSES.map((course) => {
                  const selected = courses.includes(course);
                  return (
                    <Button
                      key={course}
                      type="button"
                      variant={selected ? "default" : "outline"}
                      size="sm"
                      aria-pressed={selected}
                      onClick={() => toggleCourse(course, !selected)}
                    >
                      {course}
                    </Button>
                  );
                })}
              </div>
            </fieldset>
            <div className="space-y-2">
              <Label htmlFor="req-message">Anything else?</Label>
              <Textarea
                id="req-message"
                rows={2}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
            </div>
          </div>
        </details>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <StatefulButton
          type="submit"
          className="h-10 w-full"
          disabled={loading}
          state={busyState(loading)}
          loadingText="Sending request…"
        >
          Request access
        </StatefulButton>
      </form>
      <div className="mt-6 space-y-2 text-center text-sm text-muted-foreground">
        <p>
          Already have a code?{" "}
          <Link href="/signup?role=teacher" className="font-medium text-primary hover:underline">
            Create your account
          </Link>
        </p>
        <p>
          Student?{" "}
          <Link href="/join" className="font-medium text-primary hover:underline">
            Join a class
          </Link>
        </p>
      </div>
    </AuthSplit>
  );
}
