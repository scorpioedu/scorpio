"use client";

import { useId, useState } from "react";
import { activeProviderInfo, usd } from "@/lib/ai/provider-info";
import { exampleRequests, usageExample, usageProfiles } from "@/lib/ai/usage-example";
import { freeMonthly } from "@/lib/public-pricing";
import { Input } from "@/components/ui/input";

const provider = activeProviderInfo();

function validQuantity(value: string, min: number, max: number) {
  return value !== "" && Number.isInteger(+value) && +value >= min && +value <= max;
}

function Quantity({
  label,
  min,
  max,
  value,
  set,
}: {
  label: string;
  min: number;
  max: number;
  value: string;
  set: (value: string) => void;
}) {
  const id = useId();
  const valid = validQuantity(value, min, max);
  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">
          {label}
        </label>
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          className="h-11 w-24 tabular-nums"
          value={value}
          onChange={(event) => set(event.target.value)}
          aria-invalid={!valid}
          aria-describedby={!valid ? id + "-range" : undefined}
        />
      </div>
      <input
        type="range"
        className="h-11 w-full cursor-pointer accent-primary"
        aria-label={label + " slider"}
        min={min}
        max={max}
        value={valid ? Number(value) : min}
        onChange={(event) => set(event.target.value)}
      />
      {!valid && (
        <p id={id + "-range"} className="text-sm text-destructive">
          Enter a whole number from {min} to {max}.
        </p>
      )}
    </div>
  );
}

export function AICostCalculator() {
  const [students, setStudents] = useState("150");
  const [requests, setRequests] = useState(String(exampleRequests));
  const [mode, setMode] = useState(1);
  const valid = validQuantity(students, 1, 2000) && validQuantity(requests, 0, 3000);
  const group = useId();
  return (
    <section
      aria-label="Monthly AI cost estimator"
      className="space-y-6 rounded-2xl border bg-card p-4 sm:p-6"
    >
      <div className="grid gap-5 md:grid-cols-2 md:gap-10">
        <div className="space-y-3">
          <Quantity label="Students" min={1} max={2000} value={students} set={setStudents} />
          <Quantity
            label="Monthly requests per student"
            min={0}
            max={3000}
            value={requests}
            set={setRequests}
          />
        </div>
        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-medium">Example request size</legend>
          {usageProfiles.map((p, i) => (
            <label
              key={p.label}
              className="flex cursor-pointer items-center gap-3 border-b py-2 text-sm last:border-0"
            >
              <input
                type="radio"
                name={group}
                checked={mode === i}
                onChange={() => setMode(i)}
                className="size-4 accent-primary"
              />
              <span>
                {p.label}
                <span className="block text-xs text-muted-foreground">
                  {p.input} input and {p.output} output tokens
                </span>
              </span>
            </label>
          ))}
        </fieldset>
      </div>
      <div
        aria-live="polite"
        className="grid gap-6 border-t pt-5 md:grid-cols-[repeat(auto-fit,minmax(16rem,1fr))]"
      >
        {valid ? (
          provider.schedule.map((rate) => {
            const cost = usageExample(rate, +students, +requests, usageProfiles[mode]);
            return (
              <div key={rate.period} className="space-y-2">
                <h3 className="text-sm font-semibold">{rate.period}</h3>
                <dl className="space-y-2 text-sm tabular-nums">
                  <div className="flex justify-between gap-3">
                    <dt>AI usage</dt>
                    <dd>{usd(cost.gross)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt>Monthly credit used</dt>
                    <dd>{usd(cost.credit)}</dd>
                  </div>
                  <div className="flex justify-between gap-3 font-semibold text-accent-foreground">
                    <dt>From prepaid balance</dt>
                    <dd>{usd(cost.prepaid)}</dd>
                  </div>
                </dl>
                <p className="text-xs text-muted-foreground">
                  {usd(cost.perStudent)} per student before credit. {usd(rate.input)} per million
                  input tokens and {usd(rate.output)} per million output tokens.
                </p>
              </div>
            );
          })
        ) : (
          <p className="text-sm">Check the quantities above to see your estimate.</p>
        )}
      </div>
      <p className="text-sm text-muted-foreground">
        Estimates use {provider.model} text rates and assume the full {freeMonthly} monthly network
        credit is available. Actual usage varies. Scorpio charges no platform fee.
      </p>
    </section>
  );
}
