"use client";

import { useRef, useState } from "react";
import { ChevronRight, Eye, EyeOff, LayoutGrid, List, Search, Trash2 } from "lucide-react";
import { Latex } from "@/components/latex";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { matchesFormula, TOPICS, type Formula } from "@/lib/formula-vault";
import { cn } from "@/lib/utils";

interface Editor {
  restricted: string[];
  saving: boolean;
  initialTopic?: string;
  toggle: (id: string) => void;
  remove: (id: string) => void;
}

const topics = [{ id: "all", name: "All topics" }, ...TOPICS];

export function FormulaLibrary({ formulas, editor }: { formulas: Formula[]; editor?: Editor }) {
  const [search, setSearch] = useState("");
  const [selectedTopic, setTopic] = useState(editor?.initialTopic ?? "all");
  // Class settings can change live while a student has this topic open.
  const hasCustom = formulas.some((item) => item.category === "custom");
  const topic = selectedTopic === "custom" && !hasCustom ? "all" : selectedTopic;
  const [filter, setFilter] = useState("all");
  const [grid, setGrid] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const matches = formulas.filter((item) => {
    if (filter === "custom" && !item.isCustom) return false;
    if (filter === "hidden" && !editor?.restricted.includes(item.id)) return false;
    if (filter === "visible" && editor?.restricted.includes(item.id)) return false;
    return matchesFormula(item, search);
  });
  const grouped = TOPICS.map((t) => ({
    ...t,
    items: matches.filter((item) => item.category === t.id),
  }));
  const options = topics.filter((t) => t.id !== "custom" || hasCustom);
  const groups = grouped.filter(
    (group) => (topic === "all" || topic === group.id) && group.items.length,
  );
  const count = groups.reduce((total, group) => total + group.items.length, 0);

  function chooseTopic(id: string) {
    setTopic(id);
    // The desktop index stays in reach while reading a long list.
    if (top.current && top.current.getBoundingClientRect().top < 64) {
      top.current.scrollIntoView({ block: "start" });
    }
  }

  return (
    <div className="@container/vault min-w-0 scroll-mt-20" ref={top}>
      <div className="grid items-start gap-4 @4xl/vault:grid-cols-[13rem_minmax(0,1fr)] @4xl/vault:gap-8">
        <nav
          aria-label="Formula topics"
          className="sticky top-20 hidden space-y-1 @4xl/vault:block"
        >
          <h2 className="px-3 pb-2 text-xs font-medium text-muted-foreground">Topics</h2>
          {options.map(({ id, name }) => (
            <button
              key={id}
              type="button"
              aria-pressed={topic === id}
              onClick={() => chooseTopic(id)}
              className={cn(
                "flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-3 text-left text-sm transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
                topic === id
                  ? "bg-muted font-medium"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {name}
              <span className="text-xs font-normal tabular-nums text-muted-foreground">
                {id === "all" ? matches.length : grouped.find((g) => g.id === id)?.items.length}
              </span>
            </button>
          ))}
        </nav>
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative min-w-0 grow basis-full @2xl/vault:basis-44">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                type="search"
                placeholder="Search formulas or variables"
                aria-label="Search formulas"
                className="h-11 bg-muted/30 pl-10 md:h-10"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>
            <Select value={topic} onValueChange={chooseTopic}>
              <SelectTrigger
                aria-label="Formula category"
                className="min-w-0 flex-1 data-[size=default]:h-11 *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate md:data-[size=default]:h-10 @4xl/vault:hidden"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map(({ id, name }) => (
                  <SelectItem key={id} value={id}>
                    {name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {editor ? (
              <Select value={filter} onValueChange={setFilter}>
                <SelectTrigger
                  aria-label="Filter formulas"
                  className="data-[size=default]:h-11 md:w-40 md:data-[size=default]:h-10"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All formulas</SelectItem>
                  <SelectItem value="visible">Visible</SelectItem>
                  <SelectItem value="hidden">Hidden</SelectItem>
                  <SelectItem value="custom">Custom</SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <div
                role="group"
                aria-label="Formula layout"
                className="flex rounded-full border bg-muted/40 p-0.5"
              >
                {[false, true].map((useGrid) => {
                  const Icon = useGrid ? LayoutGrid : List;
                  const label = useGrid ? "Grid view" : "List view";
                  return (
                    <Button
                      key={label}
                      variant="ghost"
                      size="icon"
                      aria-label={label}
                      title={label}
                      aria-pressed={grid === useGrid}
                      onClick={() => setGrid(useGrid)}
                      className={cn(
                        "size-10 text-muted-foreground md:size-8",
                        grid === useGrid && "bg-background text-foreground shadow-xs",
                      )}
                    >
                      <Icon />
                    </Button>
                  );
                })}
              </div>
            )}
          </div>
          <span className="sr-only" role="status">
            {count} {count === 1 ? "formula" : "formulas"}
          </span>
          {groups.map((group) => (
            <section key={group.id} className="space-y-3" aria-label={group.name}>
              <h2 className="text-base font-semibold tracking-tight">{group.name}</h2>
              <ul
                className={cn(
                  "overflow-clip rounded-2xl border bg-card",
                  grid ? "grid gap-px bg-border @2xl/vault:grid-cols-2" : "divide-y",
                )}
              >
                {group.items.map((formula) => (
                  <FormulaRow key={formula.id} formula={formula} grid={grid} editor={editor} />
                ))}
              </ul>
            </section>
          ))}
          {!count && (
            <div className="space-y-3 rounded-2xl border bg-card px-4 py-12 text-center">
              <p className="font-medium">
                {formulas.length ? "No matching formulas" : "No formulas available for this class"}
              </p>
              {formulas.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setSearch("");
                    setTopic("all");
                    setFilter("all");
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function FormulaRow({
  formula,
  grid,
  editor,
}: {
  formula: Formula;
  grid: boolean;
  editor?: Editor;
}) {
  const [expanded, setExpanded] = useState(false);
  const hidden = editor?.restricted.includes(formula.id);
  const variables = Object.entries(formula.variables ?? {});
  const title = <span className="wrap-anywhere text-sm font-medium">{formula.name}</span>;
  return (
    <li
      className={cn(
        "min-w-0 bg-card px-4 py-3 sm:px-5",
        grid && "last:odd:col-span-full",
        hidden && "bg-muted/40 text-muted-foreground",
      )}
    >
      <div
        className={cn(
          "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-2",
          !grid && "@2xl/vault:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)_auto]",
        )}
      >
        <div className="min-w-0">
          {variables.length && !grid ? (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              className="group flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-sm text-left hover:text-primary focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ChevronRight
                aria-hidden
                className={cn(
                  "size-4 shrink-0 text-muted-foreground motion-safe:transition-transform",
                  expanded && "rotate-90",
                )}
              />
              {title}
            </button>
          ) : (
            title
          )}
          {editor && formula.isCustom && (
            <div className="text-xs text-muted-foreground">Custom</div>
          )}
        </div>
        <div
          className={cn(
            "col-span-2 row-start-2 min-w-0 overflow-x-auto py-2 text-base",
            grid ? "py-4" : "@2xl/vault:col-span-1 @2xl/vault:col-start-2 @2xl/vault:row-start-1",
            "[&_.katex-display]:m-0 [&_.katex-display>.katex]:mx-auto [&_.katex-display>.katex]:w-fit",
          )}
        >
          <Latex math={formula.latex} display />
        </div>
        {editor ? (
          <div className="flex items-center justify-end gap-1 @2xl/vault:w-36">
            {formula.isCustom && (
              <Button
                variant="ghost"
                size="icon"
                disabled={editor.saving}
                aria-label={`Delete ${formula.name}`}
                onClick={() => editor.remove(formula.id)}
                className="text-muted-foreground hover:text-destructive"
              >
                <Trash2 />
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className={cn(
                "h-10 gap-2 font-normal text-muted-foreground",
                hidden && "text-primary",
              )}
              aria-label={`Visible to students: ${formula.name}`}
              aria-pressed={!hidden}
              disabled={editor.saving}
              title={hidden ? "Show formula to students" : "Hide formula from students"}
              onClick={() => editor.toggle(formula.id)}
            >
              {hidden ? <EyeOff /> : <Eye />} {hidden ? "Hidden" : "Visible"}
            </Button>
          </div>
        ) : (
          <CopyButton
            text={formula.formula || formula.latex}
            label={`Copy ${formula.name}`}
            copiedLabel={`Copied ${formula.name}`}
            title="Copy formula"
            variant="ghost"
            size="icon"
            iconOnly
            className="size-10 text-muted-foreground"
          />
        )}
      </div>
      {(expanded || grid || formula.isCustom) && (
        <div className="space-y-3 py-2 text-sm text-muted-foreground">
          {formula.description && <p className="wrap-anywhere">{formula.description}</p>}
          {variables.length > 0 && (
            <dl className={cn("grid gap-x-6 gap-y-2", !grid && "@lg/vault:grid-cols-2")}>
              {variables.map(([symbol, meaning]) => (
                <div className="flex items-baseline gap-2" key={symbol}>
                  <dt className="min-w-8 text-foreground">
                    <Latex math={symbol} />
                  </dt>
                  <dd>{meaning}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </li>
  );
}
