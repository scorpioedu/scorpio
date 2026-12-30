"use client";

import { BookOpen } from "lucide-react";
import { FormulaLibrary } from "@/components/vault/formula-library";
import { Latex } from "@/components/latex";
import { RouteLoading } from "@/components/route-loading";
import { WorkspaceHeader } from "@/components/ui/workspace";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useStudentPortal } from "@/contexts/student-portal-context";
import { vaultFormulas } from "@/lib/formula-vault";

const constants = [
  ["Gravity near Earth’s surface", String.raw`g \approx 9.81\,\mathrm{m/s^2}`],
  ["Gravitational constant", String.raw`G \approx 6.67\times 10^{-11}\,\mathrm{N\,m^2/kg^2}`],
  ["Speed of light in vacuum", String.raw`c \approx 3.00\times 10^8\,\mathrm{m/s}`],
  ["Planck’s constant", String.raw`h \approx 6.63\times 10^{-34}\,\mathrm{J\,s}`],
];

export default function Vault() {
  const { courseId, courseData, courseReady, enrollmentError, refresh } = useStudentPortal();
  const failed = enrollmentError || (courseId && courseReady && !courseData);
  return (
    <div className="space-y-5 max-md:[&>header]:items-center max-md:[&>header]:gap-2 max-md:[&>header>div:first-child]:basis-auto max-md:[&_h1]:text-xl">
      <WorkspaceHeader
        title={
          courseData?.name ? (
            <>
              <span className="max-md:sr-only">Formula vault</span>
              <span className="md:hidden">{courseData.name}</span>
            </>
          ) : (
            "Formula vault"
          )
        }
      >
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">
              <BookOpen /> Constants
            </Button>
          </DialogTrigger>
          <DialogContent className="max-h-[90dvh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Physical constants</DialogTitle>
              <DialogDescription>Use the value in the question if one is given.</DialogDescription>
            </DialogHeader>
            <dl className="divide-y">
              {constants.map(([name, value]) => (
                <div className="min-w-0 space-y-2 py-3" key={name}>
                  <dt className="text-sm text-muted-foreground">{name}</dt>
                  <dd className="overflow-x-auto py-1">
                    <Latex math={value} />
                  </dd>
                </div>
              ))}
            </dl>
          </DialogContent>
        </Dialog>
      </WorkspaceHeader>
      {failed ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 text-sm">
          Couldn’t load your class formulas.
          <Button variant="outline" size="sm" onClick={() => void refresh({ force: true })}>
            Try again
          </Button>
        </div>
      ) : !courseReady ? (
        <RouteLoading layout="rows" label="Loading formulas…" />
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {courseData?.name && (
              <span className="hidden font-medium text-foreground md:inline">
                {courseData.name} ·{" "}
              </span>
            )}
            {courseData?.restrictedFormulaIds?.length
              ? "Your teacher has hidden some formulas. "
              : ""}
            Choose a formula to see when to use it and what each symbol means.
          </p>
          <FormulaLibrary key={courseId} formulas={vaultFormulas(courseData ?? {}, "student")} />
        </>
      )}
    </div>
  );
}
