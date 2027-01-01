import { RouteLoading } from "@/components/route-loading";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { useState, useEffect, useCallback, useRef } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { RefreshButton } from "@/components/ui/refresh-button";
import { busyState, StatefulButton } from "@/components/ui/stateful-button";
import { CopyButton } from "@/components/ui/copy-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Check, KeyRound, User, Clock, Tag } from "lucide-react";
import { ClickIcon } from "@/components/ui/click-icon";
import { PlusIcon as AnimatedPlus } from "@animateicons/react/lucide/plus-icon";
import { ShieldXIcon as AnimatedShieldX } from "@animateicons/react/lucide/shield-x-icon";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { errorMessage } from "@/lib/error-utils";

interface InviteCode {
  code: string;
  label: string | null;
  isUsed: boolean;
  createdAt: string | null;
  expiresAt: string | null;
  usedAt: string | null;
  usedByEmail: string | null;
  isPilot?: boolean;
  requestLinked?: boolean;
  revokedAt?: string | null;
}

export function TeacherInviteCodes({
  revision,
  onRevoked,
}: {
  revision: number;
  onRevoked: () => void;
}) {
  const [codes, setCodes] = useState<InviteCode[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [pilot, setPilot] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastGenerated, setLastGenerated] = useState<string | null>(null);

  const latestLoad = useRef(0);
  const fetchCodes = useCallback(async () => {
    const load = ++latestLoad.current;
    setLoading(true);
    setError(null);
    try {
      const res = await authenticatedFetch("/api/auth/teacher-code", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "list" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to load codes");
      if (load === latestLoad.current) setCodes(data.codes ?? []);
    } catch (e: unknown) {
      if (load !== latestLoad.current) return;
      setCodes([]);
      setError(errorMessage(e) ?? "Failed to load codes.");
    } finally {
      if (load === latestLoad.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads from the server when its inputs change; state is set as the request starts and finishes
    fetchCodes();
  }, [fetchCodes, revision]);

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    try {
      const res = await authenticatedFetch("/api/auth/teacher-code", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "generate", label: label.trim() || null, pilot }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to generate code");
      setLastGenerated(data.code);
      setLabel("");
      setPilot(false);
      setDialogOpen(false);
      await fetchCodes();
    } catch (e: unknown) {
      setError(errorMessage(e) ?? null);
    } finally {
      setGenerating(false);
    }
  };

  const handleRevoke = async (code: string) => {
    setRevoking(code);
    setError(null);
    try {
      const res = await authenticatedFetch("/api/auth/teacher-code", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "revoke", code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to revoke code");
      setLastGenerated((current) => (current === code ? null : current));
      onRevoked();
      await fetchCodes();
    } catch (e: unknown) {
      setError(errorMessage(e) ?? null);
    } finally {
      setRevoking(null);
    }
  };

  const formatDate = (iso: string | null) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const isExpired = (expiresAt: string | null) => {
    if (!expiresAt) return false;
    return new Date(expiresAt) < new Date();
  };

  const activeCodes = codes.filter((c) => !c.isUsed && !c.revokedAt && !isExpired(c.expiresAt));
  const usedOrExpiredCodes = codes.filter((c) => c.isUsed || c.revokedAt || isExpired(c.expiresAt));

  return (
    <Card className="border-border/60 shadow-none">
      <CardHeader>
        {/* Wraps on a phone, so the title keeps its width instead of the buttons squeezing it. */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 basis-64 items-start gap-2">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0">
              <CardTitle className="text-lg">Teacher Invite Codes</CardTitle>
              <CardDescription className="mt-0.5">
                New codes are generic and expire in 30 days. Manage request-linked invites in the
                review above.
              </CardDescription>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <RefreshButton loading={loading} failed={!!error} onClick={() => void fetchCodes()} />
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
              <DialogTrigger asChild>
                <Button size="sm" className="gap-1.5">
                  <ClickIcon icon={AnimatedPlus} className="h-3.5 w-3.5" />
                  New Code
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Generate Teacher Invite Code</DialogTitle>
                  <DialogDescription>
                    Anyone with this code can redeem it once. To require a specific email address,
                    approve the teacher’s access request instead.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 mt-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="label">Label (optional)</Label>
                    <Input
                      id="label"
                      placeholder="e.g. Reddit demo, John Smith – Lincoln HS"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && !generating && handleGenerate()}
                    />
                  </div>
                  <label className="flex items-start gap-2 text-sm">
                    <Checkbox
                      className="mt-0.5"
                      checked={pilot}
                      onCheckedChange={(on) => setPilot(on === true)}
                    />
                    <span>
                      Pilot code
                      <span className="block text-xs text-muted-foreground">
                        The teacher&apos;s new network starts as a pilot with a $10 AI budget.
                        Manage it under Pilots.
                      </span>
                    </span>
                  </label>
                  {error && <p className="text-sm text-destructive">{error}</p>}
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setDialogOpen(false);
                        setLabel("");
                        setError(null);
                      }}
                    >
                      Cancel
                    </Button>
                    <StatefulButton
                      onClick={handleGenerate}
                      disabled={generating}
                      state={busyState(generating)}
                      loadingText="Generating…"
                    >
                      Generate Code
                    </StatefulButton>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {error && !dialogOpen && (
          <div className="rounded-lg bg-destructive/10 border border-destructive/20 px-4 py-2.5 text-sm text-destructive">
            {error}
          </div>
        )}

        {/* Last generated banner */}
        <AnimatePresence>
          {lastGenerated && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary/10 border border-primary/20 px-4 py-3"
            >
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Check className="h-4 w-4 text-primary" />
                <span className="font-medium text-primary">New code generated:</span>
                <code className="font-mono font-bold tracking-widest">{lastGenerated}</code>
              </div>
              <CopyButton
                text={lastGenerated}
                iconClassName="size-3"
                variant="ghost"
                size="sm"
                className="gap-1.5 h-7 text-xs"
              />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Active", value: activeCodes.length, color: "text-green-500" },
            {
              label: "Used",
              value: usedOrExpiredCodes.filter((c) => c.isUsed && c.usedAt).length,
              color: "text-muted-foreground",
            },
            { label: "Total Generated", value: codes.length, color: "text-foreground" },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-border/50 bg-background/50 px-3 py-2 text-center"
            >
              <p className={cn("text-2xl font-bold tabular-nums", stat.color)}>{stat.value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{stat.label}</p>
            </div>
          ))}
        </div>

        {/* Active codes table */}
        {activeCodes.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Active Codes
            </p>
            <div className="rounded-lg border border-border/50 overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="text-xs">Code</TableHead>
                    <TableHead className="text-xs">
                      <Tag className="h-3 w-3 inline mr-1" />
                      Label
                    </TableHead>
                    <TableHead className="text-xs">
                      <Clock className="h-3 w-3 inline mr-1" />
                      Expires
                    </TableHead>
                    <TableHead className="text-xs text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeCodes.map((c) => (
                    <TableRow key={c.code} className="hover:bg-muted/20">
                      <TableCell className="font-mono text-sm font-medium tracking-widest">
                        {c.code}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {c.label ?? (
                          <span className="italic text-muted-foreground/50">No label</span>
                        )}
                        {c.requestLinked && (
                          <Badge variant="outline" className="ml-2 text-[10px]">
                            Request-linked
                          </Badge>
                        )}
                        {c.isPilot && (
                          <Badge
                            variant="outline"
                            className="ml-2 border-violet-400/40 text-[10px] text-violet-600"
                          >
                            Pilot
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(c.expiresAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {!c.requestLinked && (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <CopyButton
                                  text={c.code}
                                  label="Copy code"
                                  iconOnly
                                  iconClassName="size-3.5"
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 w-7 p-0"
                                />
                              </TooltipTrigger>
                              <TooltipContent>Copy code</TooltipContent>
                            </Tooltip>
                          )}
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-destructive hover:text-destructive hover:bg-destructive/10"
                                aria-label={`Revoke code ${c.code}`}
                                onClick={() => handleRevoke(c.code)}
                                disabled={revoking === c.code}
                              >
                                <ClickIcon icon={AnimatedShieldX} className="h-3.5 w-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Revoke code</TooltipContent>
                          </Tooltip>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {/* Used / expired codes */}
        {usedOrExpiredCodes.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              Used / Expired / Revoked
            </p>
            <div className="rounded-lg border border-border/50 overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="bg-muted/30">
                    <TableHead className="text-xs">Code</TableHead>
                    <TableHead className="text-xs">
                      <Tag className="h-3 w-3 inline mr-1" />
                      Label
                    </TableHead>
                    <TableHead className="text-xs">
                      <User className="h-3 w-3 inline mr-1" />
                      Used By
                    </TableHead>
                    <TableHead className="text-xs">
                      <Clock className="h-3 w-3 inline mr-1" />
                      Used At
                    </TableHead>
                    <TableHead className="text-xs">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usedOrExpiredCodes.map((c) => (
                    <TableRow key={c.code} className="opacity-60 hover:opacity-80">
                      <TableCell className="font-mono text-sm tracking-widest line-through text-muted-foreground">
                        {c.code}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {c.label ?? <span className="italic text-muted-foreground/50">—</span>}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {c.usedByEmail ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(c.usedAt)}
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className="text-xs">
                          {c.revokedAt
                            ? "Revoked"
                            : isExpired(c.expiresAt) && !c.usedAt
                              ? "Expired"
                              : "Used"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {loading && codes.length === 0 && <RouteLoading layout="records" label="Loading codes…" />}

        {!loading && !error && codes.length === 0 && (
          <div className="flex flex-col items-center justify-center py-12 text-center gap-2">
            <KeyRound className="h-8 w-8 text-muted-foreground/40" />
            <p className="text-sm text-muted-foreground">No invite codes yet.</p>
            <p className="text-xs text-muted-foreground/60">
              Generate a code to give a teacher access.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
