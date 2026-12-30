import Image from "next/image";
import { FileText, Image as ImageIcon } from "lucide-react";
import { DownloadIcon as AnimatedDownload } from "@animateicons/react/lucide/download-icon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ClickIcon } from "@/components/ui/click-icon";
import type { WorkFile } from "@/lib/firebase";

export function StudentWork({ files }: { files?: WorkFile[] }) {
  if (!files?.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-bold flex items-center gap-2">
          <FileText className="h-4 w-4" />
          Student work
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {files.map((file, index) => (
          <div
            key={index}
            className="group p-2 bg-muted/30 border rounded-lg hover:border-primary/50 transition-all"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 overflow-hidden">
                {file.type === "application/pdf" ? (
                  <FileText className="h-4 w-4 text-red-500 shrink-0" />
                ) : (
                  <ImageIcon className="h-4 w-4 text-primary shrink-0" />
                )}
                <p className="text-xs font-medium truncate w-32">{file.name}</p>
              </div>
              <Button
                aria-label={`Download ${file.name}`}
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => {
                  const link = document.createElement("a");
                  link.href = file.url;
                  link.download = file.name;
                  link.click();
                }}
              >
                <ClickIcon icon={AnimatedDownload} className="h-4 w-4" />
              </Button>
            </div>
            {file.type.startsWith("image/") && (
              <div className="relative mt-2 h-36">
                <Image
                  unoptimized
                  fill
                  src={file.url}
                  alt={file.name}
                  className="rounded object-contain"
                />
              </div>
            )}
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
