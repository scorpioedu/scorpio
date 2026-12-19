"use client";

import * as React from "react";
import { ChevronRight, Download, Leaf, LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useDelayedIconHover } from "@/hooks/use-delayed-icon-hover";
import { SlidersHorizontalIcon } from "@animateicons/react/lucide/sliders-horizontal-icon";

import { AppearancePreferences, ThemeModeControl } from "@/components/appearance-settings";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AvatarPicker } from "@/components/avatar-picker";
import { UserAvatar } from "@/components/user-avatar";
import { useAuth } from "@/contexts/auth-context";
import { useStudentAi } from "@/contexts/student-ai-context";
import {
  logout,
  resetPassword,
  changeEmail,
  deleteFullAccount,
  downloadAccountData,
  updateUserProfile,
} from "@/lib/firebase";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { toast } from "@/lib/toast";
import { Switch } from "@/components/ui/switch";
import { CompassLogo } from "@/components/ui/compass-logo";
import { AwarenessTriangle } from "@/components/awareness-triangle";
import { DataFlow } from "@/components/data-flow";
import { errorMessage } from "@/lib/error-utils";

/**
 * The Settings modal: Account, Appearance and About. Uncontrolled it brings its own icon button;
 * pass `open` and `onOpenChange` to open it from elsewhere (the sidebar's profile row), and it
 * renders no button of its own.
 */
export function SettingsDialog({
  open: openProp,
  onOpenChange,
}: { open?: boolean; onOpenChange?: (open: boolean) => void } = {}) {
  const { ref: settingsIconRef, triggerProps: settingsIconTrigger } = useDelayedIconHover();
  const { user, role, profile } = useAuth();
  const router = useRouter();

  const [ownOpen, setOwnOpen] = React.useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : ownOpen;
  const setOpen = (next: boolean) => {
    if (!controlled) setOwnOpen(next);
    onOpenChange?.(next);
  };
  const [showDeleteConfirm, setShowDeleteConfirm] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);
  const studentAi = useStudentAi();

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadAccountData();
      toast.success("Downloaded.");
    } catch (error) {
      console.error("Error downloading account data:", error);
      toast.error("Couldn't download that. Try again.");
    } finally {
      setDownloading(false);
    }
  };
  const [newEmail, setNewEmail] = React.useState("");
  const [emailChangeOpen, setEmailChangeOpen] = React.useState(false);

  /** Saves one preference and says whether it worked. */
  const savePreferences = async (preferences: Record<string, boolean>) => {
    if (!user) return;
    try {
      await updateUserProfile(user.uid, {
        preferences: { ...profile?.preferences, ...preferences },
      });
      toast.success("Saved.");
    } catch (error) {
      console.error("Error updating preferences:", error);
      toast.error("Couldn't save that. Try again.");
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push("/login");
    setOpen(false);
  };

  const handleDeleteAccount = async () => {
    if (!user) return;
    try {
      await deleteFullAccount(user.uid, role || "student");
      toast.success("Account deleted.");
      setOpen(false);
      router.push("/signup");
    } catch (error: unknown) {
      console.error("Error deleting account:", error);
      toast.error(`Couldn't delete your account: ${errorMessage(error)}`);
    }
  };

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    try {
      await resetPassword(user.email);
      toast.success("Reset link sent. Check your inbox.");
    } catch {
      toast.error("Couldn't send the reset link. Try again.");
    }
  };

  const handleEmailChange = async () => {
    if (!newEmail.trim()) return;
    try {
      await changeEmail(newEmail);
      toast.success("Check your new inbox to confirm the change.");
      setEmailChangeOpen(false);
      setNewEmail("");
    } catch {
      toast.error("Couldn't change your email. Try again.");
    }
  };

  const studentRole = role === "student";
  const impactHref =
    role === "teacher"
      ? "/teacher/sustainability"
      : studentRole && studentAi === true
        ? "/student/sustainability"
        : null;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {!controlled && (
        <DialogTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-9 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
            aria-label="Open settings"
            {...settingsIconTrigger}
          >
            <SlidersHorizontalIcon ref={settingsIconRef} size={18} />
          </Button>
        </DialogTrigger>
      )}

      <DialogContent
        aria-describedby={undefined}
        className="flex max-h-[85vh] flex-col gap-0 overflow-hidden rounded-2xl p-0 sm:h-[min(85vh,44rem)] sm:max-w-xl"
      >
        <Tabs defaultValue="account" variant="underline" className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-border/50 px-6 pt-5">
            <DialogTitle className="text-lg font-semibold tracking-tight">Settings</DialogTitle>
            <TabsList className="mt-3 h-auto gap-4 rounded-none bg-transparent p-0">
              {(
                [
                  ["account", "Account"],
                  ["appearance", "Appearance"],
                  ["about", "About"],
                ] as const
              ).map(([tab, label]) => (
                <TabsTrigger
                  key={tab}
                  value={tab}
                  className="h-auto flex-none rounded-none px-0 pb-2.5 pt-0"
                >
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <TabsContent value="account" className="m-0 space-y-6">
              <div className="flex items-center gap-3">
                <UserAvatar
                  avatar={profile?.avatar}
                  uid={user?.uid}
                  name={profile?.displayName || user?.displayName}
                  email={user?.email}
                  className="size-11 text-sm"
                />
                <div className="min-w-0">
                  <p className="truncate font-medium">{user?.displayName || "Your account"}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {user?.email}
                    {role && <span className="capitalize"> · {role}</span>}
                  </p>
                </div>
              </div>

              {user && (
                <AvatarPicker
                  uid={user.uid}
                  value={profile?.avatar}
                  name={profile?.displayName || user.displayName}
                  email={user.email}
                  seenBy={
                    studentRole ? "Your teacher" : role === "teacher" ? "Your students" : undefined
                  }
                />
              )}

              <SettingsSection title="Preferences">
                {!studentRole && (
                  <SettingsRow
                    htmlFor="auto-redirect-toggle"
                    label="Go straight to your portal"
                    description="After you sign in, skip the home page."
                  >
                    <Switch
                      id="auto-redirect-toggle"
                      checked={profile?.preferences?.autoRedirectPortal ?? true}
                      onCheckedChange={(on) => savePreferences({ autoRedirectPortal: on })}
                    />
                  </SettingsRow>
                )}
                {(role === "teacher" || studentRole) && (
                  <SettingsRow
                    htmlFor="assignment-emails-toggle"
                    label={studentRole ? "Assignment emails" : "Email my students"}
                    description={
                      studentRole
                        ? "New work, a reminder the day before it's due, and your results."
                        : "New assignments, a reminder the day before work is due, and results once you've reviewed them."
                    }
                  >
                    <Switch
                      id="assignment-emails-toggle"
                      checked={
                        studentRole
                          ? !(profile?.preferences?.disableStudentEmails ?? false)
                          : !(profile?.preferences?.disableAssignmentEmails ?? false)
                      }
                      onCheckedChange={(on) =>
                        // Teachers turn off emails to their students; students turn off their own.
                        savePreferences(
                          studentRole
                            ? { disableStudentEmails: !on }
                            : { disableAssignmentEmails: !on },
                        )
                      }
                    />
                  </SettingsRow>
                )}
                {role === "teacher" && (
                  <SettingsRow
                    htmlFor="weekly-digest-toggle"
                    label="Weekly summary email"
                    description="Mondays: what was turned in, what's missing and the common mistakes. Skipped in quiet weeks."
                  >
                    <Switch
                      id="weekly-digest-toggle"
                      checked={!(profile?.preferences?.disableWeeklyDigest ?? false)}
                      onCheckedChange={(on) => savePreferences({ disableWeeklyDigest: !on })}
                    />
                  </SettingsRow>
                )}
                {role === "teacher" && (
                  <SettingsRow
                    htmlFor="credit-emails-toggle"
                    label="Low AI balance email"
                    description="A monthly heads-up when your network's AI balance is running low."
                  >
                    <Switch
                      id="credit-emails-toggle"
                      checked={!(profile?.preferences?.disableCreditEmails ?? false)}
                      onCheckedChange={(on) => savePreferences({ disableCreditEmails: !on })}
                    />
                  </SettingsRow>
                )}
                {impactHref && (
                  <SettingsRow
                    label="Green Impact"
                    description={
                      role === "teacher"
                        ? "See the estimated energy, water, and paper impact of AI hints and digital assignments."
                        : "See the estimated energy and water footprint of your Raise chats."
                    }
                  >
                    <Button
                      variant="outline"
                      size="sm"
                      className="cursor-pointer gap-1.5"
                      onClick={() => {
                        setOpen(false);
                        router.push(impactHref);
                      }}
                    >
                      <Leaf className="size-3.5 text-emerald-500" />
                      View impact
                    </Button>
                  </SettingsRow>
                )}
              </SettingsSection>

              <SettingsSection title="Sign-in">
                <SettingsRow
                  label="Password"
                  description="We'll email you a link to set a new one."
                >
                  <Button variant="outline" size="sm" onClick={handlePasswordReset}>
                    Reset password
                  </Button>
                </SettingsRow>
                <SettingsRow label="Email" description={user?.email ?? undefined}>
                  <Button variant="outline" size="sm" onClick={() => setEmailChangeOpen(true)}>
                    Change email
                  </Button>
                </SettingsRow>
                <SettingsRow label="Sign out" description="On this device.">
                  <Button variant="outline" size="sm" onClick={handleLogout}>
                    <LogOut /> Sign out
                  </Button>
                </SettingsRow>
              </SettingsSection>

              <SettingsSection title="Your data">
                <SettingsRow
                  label="Download your data"
                  description="One file with your account, answers, grades, notebook and Raise chats."
                >
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={downloading}
                    onClick={handleDownload}
                  >
                    <Download /> {downloading ? "Preparing" : "Download"}
                  </Button>
                </SettingsRow>
                <SettingsRow
                  label="Delete your account"
                  description="Removes your account and your work for good."
                >
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                    onClick={() => setShowDeleteConfirm(true)}
                  >
                    Delete
                  </Button>
                </SettingsRow>
              </SettingsSection>
            </TabsContent>

            <TabsContent value="appearance" className="m-0 space-y-6">
              <div className="space-y-2">
                <h3 className="text-sm font-medium">Theme</h3>
                <ThemeModeControl />
              </div>
              <AppearancePreferences />
            </TabsContent>

            <TabsContent value="about" className="m-0 space-y-6">
              <div className="flex items-center gap-3">
                <CompassLogo className="size-9 shrink-0 text-foreground" />
                <div className="min-w-0">
                  <p className="font-inter text-lg font-black leading-tight tracking-tight">
                    Scorpio
                  </p>
                  <p className="text-sm text-muted-foreground">To reason is human.</p>
                </div>
              </div>

              {/* Wording rules: "not for profit" is fine; never "nonprofit organization", "charity",
                  "donate", "tax-deductible" or "applying" (no 501(c)(3) has been filed). */}
              <section className="space-y-2">
                <h3 className="text-sm font-medium">What Scorpio is</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {studentRole
                    ? "A place to do your physics: lessons to read, problems to practise and the assignments your teacher sets. It is free, run not for profit, with no investors and no ads."
                    : "Full AP Physics courses ready to assign, with lessons, practice and feedback for every student. It is free, run not for profit, with no investors and no ads."}
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-medium">AI is optional</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {studentRole
                    ? "Reasoning belongs to the student and teacher. Our core uses no AI, and Raise stays off unless your teacher turns it on. Even when it is on, Raise is constrained specifically to protect human reasoning — it gives hints and questions, and refuses to think for you."
                    : "Reasoning belongs to the student and teacher. Our core uses no AI, and Raise stays off for students unless you turn it on for a class. Even when it is on, Raise is constrained specifically to protect human reasoning — it refuses to think for students, leading back to first principles instead, and our paper sets out the method."}
                </p>
                {studentRole && studentAi !== null && (
                  <p className="flex items-center gap-2 rounded-lg border border-border/50 px-3 py-2 text-sm">
                    <span
                      aria-hidden="true"
                      className={
                        studentAi
                          ? "size-2 shrink-0 rounded-full bg-emerald-500"
                          : "size-2 shrink-0 rounded-full bg-muted-foreground/50"
                      }
                    />
                    <span className="text-foreground">
                      {!profile?.courseId
                        ? "You are not in a class, so AI is off."
                        : studentAi
                          ? "AI is on for your class. Your teacher turned it on."
                          : "AI is off for your class right now."}
                    </span>
                  </p>
                )}
                <AwarenessTriangle compact className="pt-3" />
                <p className="pt-2 text-center text-xs text-muted-foreground">
                  Each AI hint costs a little energy. We measure it and keep it small.
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-sm font-medium">Where your data goes</h3>
                <DataFlow
                  audience={studentRole ? "student" : role === "teacher" ? "teacher" : "everyone"}
                />
                <p className="text-sm leading-relaxed text-muted-foreground">
                  You can download a copy of your data, or delete your account and everything in it,
                  from the Account tab.
                </p>
              </section>

              <SettingsSection title="Learn more">
                {[
                  { label: "About Scorpio", href: "/about" },
                  { label: "Read the paper", href: "/research" },
                  { label: "Contact and support", href: "/contact" },
                  { label: "Sustainability", href: "/sustainability" },
                  { label: "For schools and families", href: "/schools" },
                  { label: "Privacy", href: "/privacy" },
                  { label: "Terms", href: "/terms" },
                ].map((item) => (
                  <li key={item.href}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        router.push(item.href);
                      }}
                      className="flex w-full cursor-pointer items-center justify-between px-4 py-3 text-left text-sm transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                    >
                      {item.label}
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </button>
                  </li>
                ))}
              </SettingsSection>
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={showDeleteConfirm}
        onOpenChange={setShowDeleteConfirm}
        title="Delete your account?"
        description="This removes your account, your history and everything you turned in or made. It can't be undone."
        onConfirm={handleDeleteAccount}
        confirmText="Delete account"
        variant="destructive"
      />

      {/* Email Change Dialog */}
      <Dialog open={emailChangeOpen} onOpenChange={setEmailChangeOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Change email</DialogTitle>
            <DialogDescription>
              We&apos;ll send a link to the new address. The change happens when you open it.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label htmlFor="new-email-input">New email</Label>
              <Input
                id="new-email-input"
                type="email"
                placeholder="name@example.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => setEmailChangeOpen(false)}
                className="rounded-xl cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                onClick={handleEmailChange}
                disabled={!newEmail.trim()}
                className="rounded-xl cursor-pointer"
              >
                Change email
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Dialog>
  );
}

/** A titled group of rows in one bordered list. */
function SettingsSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">{title}</h3>
      <ul className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/50">
        {children}
      </ul>
    </section>
  );
}

/** One setting: its name and a line about it on the left, its control on the right. */
function SettingsRow({
  label,
  description,
  htmlFor,
  children,
}: {
  label: string;
  description?: string;
  htmlFor?: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0 space-y-0.5">
        {htmlFor ? (
          <Label htmlFor={htmlFor} className="cursor-pointer text-sm font-medium">
            {label}
          </Label>
        ) : (
          <p className="text-sm font-medium">{label}</p>
        )}
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </li>
  );
}
