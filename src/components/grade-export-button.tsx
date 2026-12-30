"use client";

import { Button } from "@/components/ui/button";
import { ClickIcon } from "@/components/ui/click-icon";
import { DownloadIcon as AnimatedDownload } from "@animateicons/react/lucide/download-icon";

import { gradeCsv, type GradeData, type GradeSheetData } from "@/lib/grade-csv";

interface GradeExportButtonProps {
  data: GradeData[] | GradeSheetData;
  filename?: string;
  compactOnMobile?: boolean;
}

export function GradeExportButton({
  data,
  compactOnMobile,
  filename = "scorpio-grades.csv",
}: GradeExportButtonProps) {
  const empty = Array.isArray(data) ? !data.length : !data.students.length;
  const exportToCsv = () => {
    if (empty) return;
    const csvContent = gradeCsv(data);
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <Button variant="outline" size="sm" onClick={exportToCsv} disabled={empty} className="gap-2">
      <ClickIcon icon={AnimatedDownload} className="size-4" />
      {compactOnMobile ? (
        <>
          <span className="sm:hidden">Export</span>
          <span className="hidden sm:inline">Export Grades (.CSV)</span>
        </>
      ) : (
        "Export Grades (.CSV)"
      )}
    </Button>
  );
}
