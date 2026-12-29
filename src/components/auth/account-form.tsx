"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { EyeIcon as AnimatedEye } from "@animateicons/react/lucide/eye-icon";
import { EyeOffIcon as AnimatedEyeOff } from "@animateicons/react/lucide/eye-off-icon";
import { GraduationCapIcon } from "@animateicons/react/lucide/graduation-cap-icon";
import { PresentationIcon } from "@animateicons/react/lucide/presentation-icon";
import { Button } from "@/components/ui/button";
import { ClickIcon } from "@/components/ui/click-icon";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

type Role = "student" | "teacher";

export function AccountTabs({
  role,
  onChange,
  children,
}: {
  role: Role;
  onChange: (role: Role) => void;
  children: ReactNode;
}) {
  return (
    <Tabs
      value={role}
      className="gap-6"
      onValueChange={(value) => onChange(value === "teacher" ? "teacher" : "student")}
    >
      <TabsList aria-label="Account type" className="grid h-10 w-full grid-cols-2">
        <TabsTrigger value="student">
          <ClickIcon icon={GraduationCapIcon} /> Student
        </TabsTrigger>
        <TabsTrigger value="teacher">
          <ClickIcon icon={PresentationIcon} /> Teacher
        </TabsTrigger>
      </TabsList>
      <TabsContent key={role} value={role}>
        {children}
      </TabsContent>
    </Tabs>
  );
}

export function SecretInput({
  secret = "password",
  className,
  ...props
}: ComponentProps<typeof Input> & { secret?: "password" | "access code" }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input
        {...props}
        type={visible ? "text" : "password"}
        className={cn("h-10 pr-10", className)}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={`${visible ? "Hide" : "Show"} ${secret}`}
        onClick={() => setVisible(!visible)}
        className="absolute inset-y-0 right-0 my-auto text-muted-foreground"
      >
        <ClickIcon icon={visible ? AnimatedEyeOff : AnimatedEye} />
      </Button>
    </div>
  );
}
