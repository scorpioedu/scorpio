import { CreditCard, MonitorSmartphone } from "lucide-react";

import { GeminiLogo, GoogleCloudLogo, ResendLogo, VercelLogo } from "@/components/ui/brand-logos";
import { ClaudeLogo } from "@/components/ui/claude-logo";
import { activeProviderInfo } from "@/lib/ai/provider-info";
import { cn } from "@/lib/utils";

/**
 * Where a person's data goes and where it is kept, one row per place. Shown in Settings → About and
 * on the privacy page, so the two can never disagree.
 *
 * Every line here is a statement about the running system. Before changing one, check the code:
 * storage is Firebase (Firestore location nam5, functions in us-central1), AI text is masked by
 * functions/src/pii.ts, uploads are never attached to an AI call, email goes through Resend,
 * payments through Polar, page counts through Vercel Web Analytics, and the browser keeps only
 * appearance settings. The AI row follows the provider switch (src/lib/ai/provider-info.ts).
 */
export function DataFlow({
  audience = "everyone",
  className,
}: {
  /** Who is reading: changes "your teacher" wording and drops the billing row for students. */
  audience?: "student" | "teacher" | "everyone";
  className?: string;
}) {
  const provider = activeProviderInfo();
  const student = audience === "student";

  const rows = [
    {
      icon: <GoogleCloudLogo className="size-4" />,
      place: "Google Cloud, United States",
      role: "Where it is stored",
      text: student
        ? "Your name, email, class, answers, files you upload, grades, notebook and Raise chats. This is the only place your work is kept. Your teacher can see what you do in their class."
        : "Names, emails, classes, assignments, answers, uploaded files, grades, notebooks and Raise chats. This is the only place schoolwork is kept. A teacher can see the work of students in their own classes.",
    },
    {
      icon: <VercelLogo className="size-3.5" />,
      place: "Vercel",
      role: "Runs the website",
      text: "Carries what you send to storage and back. Your work is not stored there. It also counts page visits, with no cookies and without knowing who you are.",
    },
    {
      icon:
        provider.id === "claude" ? (
          <ClaudeLogo className="size-4 text-[#D97757]" />
        ) : (
          <GeminiLogo className="size-4" />
        ),
      place: `${provider.company} (${provider.model})`,
      role: "Only when AI is used",
      text: student
        ? `If your teacher turns Raise on, or uses AI to draft a grade, the question and what you wrote are sent to ${provider.company} to write the reply. Scorpio first masks emails, phone numbers and the names it knows, though masking can miss things. Files you upload are not sent. With AI off, nothing goes to ${provider.company}.`
        : `When Raise is on for a class, or AI drafts a grade or an assignment, the relevant text is sent to ${provider.company} to write the reply. Scorpio first masks emails, phone numbers and the names it knows, though masking can miss things. Uploaded files are not sent. With AI off, nothing goes to ${provider.company}.`,
    },
    {
      icon: <ResendLogo className="size-3.5" />,
      place: "Resend",
      role: "Sends email",
      text: "Gets your email address and the text of each message Scorpio sends you, such as a new assignment, a reminder or your results.",
    },
    ...(student
      ? []
      : [
          {
            icon: <CreditCard className="size-4" aria-hidden="true" />,
            place: "Polar",
            role: "Takes payment",
            text: "Handles the payment when a teacher or school buys AI credits. Students never pay.",
          },
        ]),
    {
      icon: <MonitorSmartphone className="size-4" aria-hidden="true" />,
      place: "This device",
      role: "Stays in your browser",
      text: "Your theme, colour and font choices, and the sign-in that keeps you logged in.",
    },
  ];

  return (
    <div className={cn("space-y-3", className)}>
      <ul className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/50">
        {rows.map((row) => (
          <li key={row.place} className="flex gap-3 px-4 py-3">
            <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border border-border/60 text-foreground">
              {row.icon}
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium text-foreground">
                {row.place}
                <span className="block text-xs font-normal text-muted-foreground sm:ml-2 sm:inline">
                  {row.role}
                </span>
              </p>
              <p className="text-sm leading-relaxed text-muted-foreground">{row.text}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Scorpio does not sell your data and shows no ads. Nowhere else receives it.
      </p>
    </div>
  );
}
