"use client";

import { X } from "lucide-react";

import { AVATARS, findAvatar } from "@/components/avatar-art";
import { AvatarOptions } from "@/components/avatar-picker";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useAuth } from "@/contexts/auth-context";
import { INITIALS_AVATAR } from "@/lib/avatars";
import { updateUserProfile } from "@/lib/firebase";
import { toast } from "@/lib/toast";

/**
 * Student Home: a one-time card that offers the profile pictures right there. It goes away for
 * good once the student picks anything (a picture or their initials) or closes it.
 */
export function AvatarNudge() {
  const { user, profile } = useAuth();
  if (!user || !profile || AVATARS.length === 0) return null;
  const chosen = profile.avatar === INITIALS_AVATAR || !!findAvatar(profile.avatar);
  if (chosen || profile.preferences?.avatarNudgeDismissed) return null;

  const dismiss = () =>
    updateUserProfile(user.uid, {
      preferences: { ...profile.preferences, avatarNudgeDismissed: true },
    }).catch((error) => console.error("Error dismissing the profile picture card:", error));

  return (
    <Card className="shadow-none">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="min-w-0">
          <CardTitle className="text-lg">Pick your profile picture</CardTitle>
          <CardDescription className="mt-1">
            Your teacher will see it next to your name. You can change it any time in Settings.
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Not now"
          onClick={dismiss}
          className="-mr-2 -mt-2 shrink-0"
        >
          <X aria-hidden="true" className="size-4" />
        </Button>
      </CardHeader>
      <CardContent>
        <AvatarOptions
          uid={user.uid}
          value={profile.avatar}
          name={profile.displayName || user.displayName}
          email={user.email}
          onSaved={() => toast.success("Saved. Change it any time in Settings.")}
        />
      </CardContent>
    </Card>
  );
}
