"use client";

import { useState } from "react";
import { X } from "lucide-react";

import { AVATARS, findAvatar } from "@/components/avatar-art";
import { AvatarOptions } from "@/components/avatar-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { UserAvatar } from "@/components/user-avatar";
import { useAuth } from "@/contexts/auth-context";
import { INITIALS_AVATAR } from "@/lib/avatars";
import { updateUserProfile } from "@/lib/firebase";
import { toast } from "@/lib/toast";

/**
 * Student Home: a compact one-time prompt that lets the student pick a profile picture in a dialog
 * without pushing their upcoming assignment down the page.
 */
export function AvatarNudge() {
  const { user, profile } = useAuth();
  const [pickerOpen, setPickerOpen] = useState(false);

  if (!user || !profile || AVATARS.length === 0) return null;
  const chosen = profile.avatar === INITIALS_AVATAR || !!findAvatar(profile.avatar);
  if (chosen || profile.preferences?.avatarNudgeDismissed) return null;

  const dismiss = () =>
    updateUserProfile(user.uid, {
      preferences: { ...profile.preferences, avatarNudgeDismissed: true },
    }).catch((error) => console.error("Error dismissing the profile picture card:", error));

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <UserAvatar
            avatar={profile.avatar}
            uid={user.uid}
            name={profile.displayName || user.displayName}
            email={user.email}
            className="rounded-xl border border-primary/20 font-bold"
          />
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-medium text-foreground">Pick your profile picture</p>
            <p className="text-pretty text-xs text-muted-foreground">
              Your teacher will see it next to your name.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPickerOpen(true)}
            className="cursor-pointer"
          >
            Choose
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Not now"
            onClick={dismiss}
            className="size-8 text-muted-foreground"
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>
      </div>

      <Dialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Pick your profile picture</DialogTitle>
            <DialogDescription>
              Your teacher will see it next to your name. You can change it any time in Settings.
            </DialogDescription>
          </DialogHeader>
          <AvatarOptions
            uid={user.uid}
            value={profile.avatar}
            name={profile.displayName || user.displayName}
            email={user.email}
            onSaved={() => {
              setPickerOpen(false);
              toast.success("Saved. Change it any time in Settings.");
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
