"use client";

import * as React from "react";
import { Loader2, Sparkles, Wand2, CheckCircle2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MarkdownRenderer } from "@/components/markdown-renderer";
import { RaiseImpactNote } from "@/components/student/raise-impact-note";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import type { CanvasEdge, CanvasNode } from "@/lib/canvas/types";
import { toast } from "@/lib/toast";

interface CanvasAiPanelProps {
  studentId: string;
  canvasSummary: string;
  onInsertNodes: (nodes: CanvasNode[], edges: CanvasEdge[]) => void;
  onClose: () => void;
}

export function CanvasAiPanel({
  studentId,
  canvasSummary,
  onInsertNodes,
  onClose,
}: CanvasAiPanelProps) {
  const [tab, setTab] = React.useState<"problem" | "check">("problem");
  const [problemText, setProblemText] = React.useState("");
  const [questionText, setQuestionText] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [summary, setSummary] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<string | null>(null);

  const handleProblemToNodes = async () => {
    if (!problemText.trim() || loading) return;
    setLoading(true);
    setSummary(null);
    try {
      const res = await authenticatedFetch("/api/student/canvas/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          mode: "problem-to-canvas",
          prompt: problemText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not generate nodes from problem.");
        return;
      }
      if (Array.isArray(data.nodes) && data.nodes.length > 0) {
        onInsertNodes(data.nodes, Array.isArray(data.edges) ? data.edges : []);
        setSummary(data.summary || `Added ${data.nodes.length} nodes to your canvas.`);
        toast.success(`Added ${data.nodes.length} nodes to canvas`);
      } else {
        toast.error("Raise could not build nodes for that prompt. Try adding more specifics.");
      }
    } catch {
      toast.error("Network error contacting Raise.");
    } finally {
      setLoading(false);
    }
  };

  const handleCheckSetup = async () => {
    if (loading) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await authenticatedFetch("/api/student/canvas/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          mode: "check-canvas",
          canvasSummary,
          prompt: questionText.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Could not check your canvas right now.");
        return;
      }
      setFeedback(data.feedback || "No feedback returned.");
    } catch {
      toast.error("Network error contacting Raise.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <aside className="flex h-full w-80 shrink-0 flex-col border-l border-border bg-background/95 backdrop-blur-sm sm:w-96">
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-primary" />
          <h2 className="text-sm font-semibold">Raise in Canvas</h2>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close Raise AI panel"
          className="size-7 cursor-pointer"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as "problem" | "check")}
          className="flex flex-1 flex-col"
        >
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="problem" className="text-xs">
              Problem → Nodes
            </TabsTrigger>
            <TabsTrigger value="check" className="text-xs">
              Check Setup
            </TabsTrigger>
          </TabsList>

          <TabsContent value="problem" className="mt-3 flex flex-1 flex-col gap-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Paste a physics word problem and Raise will drop a starting diagram, formula nodes,
              and a derivation note onto your board.
            </p>
            <Textarea
              value={problemText}
              onChange={(e) => setProblemText(e.target.value)}
              rows={5}
              placeholder="e.g. A 5 kg block is pulled up a 30° incline (μ = 0.2) by a 40 N force. Find its acceleration and kinetic energy after 3 s."
              className="text-xs leading-relaxed"
            />
            <Button
              type="button"
              onClick={() => void handleProblemToNodes()}
              disabled={loading || !problemText.trim()}
              className="w-full gap-1.5"
              size="sm"
            >
              {loading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Wand2 className="size-3.5" />
              )}
              Turn into Board Tiles
            </Button>
            {summary && (
              <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 text-xs leading-relaxed">
                <MarkdownRenderer className="prose-xs">{summary}</MarkdownRenderer>
              </div>
            )}
          </TabsContent>

          <TabsContent value="check" className="mt-3 flex flex-1 flex-col gap-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Ask Raise to review your current tiles, parameters, and wires for physics consistency
              and hint the next step.
            </p>
            <Textarea
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              rows={3}
              placeholder="Optional: what are you trying to solve or verify?"
              className="text-xs leading-relaxed"
            />
            <Button
              type="button"
              onClick={() => void handleCheckSetup()}
              disabled={loading}
              className="w-full gap-1.5"
              size="sm"
            >
              {loading ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <CheckCircle2 className="size-3.5" />
              )}
              Check My Setup & Hint
            </Button>
            {feedback && (
              <div className="rounded-xl border border-border bg-muted/30 p-3 text-xs leading-relaxed">
                <MarkdownRenderer className="prose-xs">{feedback}</MarkdownRenderer>
              </div>
            )}
          </TabsContent>
        </Tabs>

        <div className="mt-4 border-t border-border pt-3">
          <RaiseImpactNote />
        </div>
      </div>
    </aside>
  );
}
