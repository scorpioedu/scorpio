// One repair attempt for a diagram that fails the audit, on Claude only.
import { repairFailedDiagram, type RepairCall } from "@/lib/diagram/repair";
import { auditDiagramBlocks, failingDiagramBlocks } from "@/lib/diagram/blocks";

const mockGenerate = jest.fn();
jest.mock("@/lib/ai/config", () => ({
  model: { generateContent: (...args: unknown[]) => mockGenerate(...args) },
  CONTEXT_WINDOW_SIZE: 10,
}));

const GOOD = 'scene\nground 0..5\nblock A 2,0 "m"\ndim 0,0 2,0 "L = $2 m"';
const BAD = 'scene\nground 0..5\nblock A 2,0 "m"\ndim 0 2 "L = $2 m"';
const reply = (src: string) =>
  `Here is the setup:\n\n\`\`\`dg\n${src}\n\`\`\`\n\nWhat forces act on the block?`;
const answer = (text: string) => ({ text, inputTokens: 900, outputTokens: 40 });

describe("repairFailedDiagram", () => {
  it("makes no call when every diagram passes, or there is none", async () => {
    const call = jest.fn();
    expect(auditDiagramBlocks(reply(GOOD)).dropped).toEqual([]);
    expect((await repairFailedDiagram(reply(GOOD), call)).attempted).toBe(false);
    expect((await repairFailedDiagram("No diagram here.", call)).attempted).toBe(false);
    expect(call).not.toHaveBeenCalled();
  });

  it("replaces a failed block with a fix that passes the audit", async () => {
    expect(failingDiagramBlocks(reply(BAD))).toHaveLength(1);
    const call: RepairCall = jest.fn(async () => answer(GOOD));
    const r = await repairFailedDiagram(reply(BAD), call, "physics-1");
    expect(r).toMatchObject({
      attempted: true,
      repaired: true,
      usage: { inputTokens: 900, outputTokens: 40 },
    });
    expect(r.text).toContain('dim 0,0 2,0 "L = $2 m"');
    expect(r.text.startsWith("Here is the setup:")).toBe(true);
    expect(r.text.endsWith("What forces act on the block?")).toBe(true);
    expect(auditDiagramBlocks(r.text)).toMatchObject({ kept: 1, dropped: [] });
    const sent = (call as jest.Mock).mock.calls[0][0];
    expect(sent.prompt).toContain('dim 0 2 "L = $2 m"');
    expect(sent.prompt).toContain("expected a point");
    expect(sent.system).toContain("Syntax checks");
  });

  it("accepts a fix the model wrapped in a fence", async () => {
    const r = await repairFailedDiagram(reply(BAD), async () => answer("```dg\n" + GOOD + "\n```"));
    expect(r.repaired).toBe(true);
    expect(auditDiagramBlocks(r.text).kept).toBe(1);
  });

  it("rejects a fix that is a different diagram: new kind, new arrows or new labels", async () => {
    const original = reply(BAD);
    for (const fix of [
      'fbd box "m"\nf down F_g 1\nf up F_N 1',
      GOOD + '\nf A.t up 1 "F_N"',
      'scene\nground 0..5\nblock A 2,0 "m"\ndim 0,0 2,0 "the answer is 4 m/s"',
    ]) {
      const r = await repairFailedDiagram(original, async () => answer(fix));
      expect(r).toMatchObject({ attempted: true, repaired: false, text: original });
    }
  });

  it("repairs the block that failed, not an identical one that passed", async () => {
    const twice = `${reply(BAD)}\n\nAnd again:\n\n\`\`\`dg\n${GOOD}\n\`\`\`\n`;
    const [bad] = failingDiagramBlocks(twice);
    expect(twice.slice(bad.index, bad.index + bad.block.length)).toBe(bad.block);
    const r = await repairFailedDiagram(twice, async () => answer(GOOD));
    expect(r.repaired).toBe(true);
    expect(auditDiagramBlocks(r.text)).toMatchObject({ kept: 2, dropped: [] });
  });

  it("returns the original text when the fix still fails, is empty, or the call throws", async () => {
    const original = reply(BAD);
    for (const call of [
      async () => answer(BAD),
      async () => answer("   "),
      async () => answer("Sorry, I cannot fix this."),
      async () => {
        throw new Error("AI provider returned 529");
      },
    ] as RepairCall[]) {
      const r = await repairFailedDiagram(original, call);
      expect(r.text).toBe(original);
      expect(r.repaired).toBe(false);
      expect(r.attempted).toBe(true);
    }
  });
});

describe("repair billing", () => {
  it("runs under its own type so the student's hint counter is not raised twice", async () => {
    const { billingContext } = await import("@/lib/billing-context");
    const { helpSolveProblem } = await import("@/lib/ai/tutor");
    const { DIAGRAM_REPAIR_TYPE } = await import("@/lib/ai/diagram-repair");
    const saved = { provider: process.env.AI_PROVIDER, diagrams: process.env.RAISE_DIAGRAMS };
    process.env.AI_PROVIDER = "claude";
    process.env.RAISE_DIAGRAMS = "on";
    jest.spyOn(console, "warn").mockImplementation(() => {});
    const seen: (string | undefined)[] = [];
    mockGenerate.mockReset();
    mockGenerate.mockImplementation(async () => {
      seen.push(billingContext.getStore()?.type);
      const first = seen.length === 1;
      return {
        response: Promise.resolve({
          text: () => (first ? reply(BAD) : GOOD),
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
          candidates: [{ finishReason: "STOP" }],
        }),
      };
    });
    await billingContext.run({ organizationId: "org", userId: "student", type: "tutor" }, () =>
      helpSolveProblem("Draw a block on the floor."),
    );
    expect(seen).toEqual(["tutor", DIAGRAM_REPAIR_TYPE]);
    expect(billingContext.getStore()).toBeUndefined();
    jest.restoreAllMocks();
    for (const [k, v] of [
      ["AI_PROVIDER", saved.provider],
      ["RAISE_DIAGRAMS", saved.diagrams],
    ] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
});

describe("tutor replies", () => {
  const saved = { provider: process.env.AI_PROVIDER, diagrams: process.env.RAISE_DIAGRAMS };
  const response = (text: string) => ({
    response: Promise.resolve({
      text: () => text,
      usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 200 },
      candidates: [{ finishReason: "STOP" }],
    }),
  });
  beforeEach(() => {
    mockGenerate.mockReset();
    jest.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    jest.restoreAllMocks();
    for (const [k, v] of [
      ["AI_PROVIDER", saved.provider],
      ["RAISE_DIAGRAMS", saved.diagrams],
    ] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it("on Gemini a failed diagram is dropped with no second call, as before", async () => {
    delete process.env.AI_PROVIDER;
    process.env.RAISE_DIAGRAMS = "on";
    mockGenerate.mockResolvedValueOnce(response(reply(BAD)));
    const { helpSolveProblem } = await import("@/lib/ai/tutor");
    const r = await helpSolveProblem("Draw a block on the floor.");
    expect(mockGenerate).toHaveBeenCalledTimes(1);
    expect(r.text).not.toContain("```dg");
    expect(r.usage).toEqual({ inputTokens: 1000, outputTokens: 200 });
  });

  it("on Claude a failed diagram gets one repair call and its tokens are counted", async () => {
    process.env.AI_PROVIDER = "claude";
    process.env.RAISE_DIAGRAMS = "on";
    mockGenerate.mockResolvedValueOnce(response(reply(BAD))).mockResolvedValueOnce({
      response: Promise.resolve({
        text: () => GOOD,
        usageMetadata: { promptTokenCount: 900, candidatesTokenCount: 40 },
      }),
    });
    const { helpSolveProblem } = await import("@/lib/ai/tutor");
    const r = await helpSolveProblem(
      "Draw a block on the floor.",
      [],
      "FULL",
      undefined,
      [],
      "physics-1",
    );
    expect(mockGenerate).toHaveBeenCalledTimes(2);
    expect(mockGenerate.mock.calls[1][0].generationConfig.maxOutputTokens).toBe(600);
    expect(mockGenerate.mock.calls[1][0].scrubLevel).toBe("contact");
    // A repair gets a short time limit, not the full 60 s of an ordinary call.
    expect(mockGenerate.mock.calls[1][0].timeoutMs).toBe(15000);
    expect(mockGenerate.mock.calls[0][0].timeoutMs).toBeUndefined();
    expect(r.text).toContain("dim 0,0 2,0");
    expect(r.usage).toEqual({ inputTokens: 1900, outputTokens: 240 });
  });

  it("removes the name mask on Claude only; a Gemini reply comes back as written", async () => {
    const greeting = "Hi [NAME], welcome back! What is the net force?";
    const { helpSolveProblem } = await import("@/lib/ai/tutor");
    delete process.env.AI_PROVIDER;
    mockGenerate.mockResolvedValueOnce(response(greeting));
    expect((await helpSolveProblem("Help")).text).toBe(greeting);
    process.env.AI_PROVIDER = "claude";
    mockGenerate.mockResolvedValueOnce(response(greeting));
    expect((await helpSolveProblem("Help")).text).toBe("Hi, welcome back! What is the net force?");
  });

  it("on Claude a good diagram, or diagrams switched off, means no repair call", async () => {
    process.env.AI_PROVIDER = "claude";
    process.env.RAISE_DIAGRAMS = "on";
    mockGenerate.mockResolvedValueOnce(response(reply(GOOD)));
    const { explainPhysicsConcept, assistTeacher } = await import("@/lib/ai/tutor");
    await explainPhysicsConcept("What is friction?");
    expect(mockGenerate).toHaveBeenCalledTimes(1);
    delete process.env.RAISE_DIAGRAMS;
    mockGenerate.mockResolvedValueOnce(response(reply(BAD)));
    const r = await assistTeacher("Draw a block.");
    expect(mockGenerate).toHaveBeenCalledTimes(2);
    expect(r.text).not.toContain("```dg");
  });

  it("on Claude a repair that throws still returns the reply without the diagram", async () => {
    process.env.AI_PROVIDER = "claude";
    process.env.RAISE_DIAGRAMS = "on";
    mockGenerate
      .mockResolvedValueOnce(response(reply(BAD)))
      .mockRejectedValueOnce(new Error("budget"));
    const { helpSolveProblem } = await import("@/lib/ai/tutor");
    const r = await helpSolveProblem("Draw a block on the floor.");
    expect(r.text).toContain("What forces act on the block?");
    expect(r.text).not.toContain("```dg");
    expect(r.usage).toEqual({ inputTokens: 1000, outputTokens: 200 });
  });
});
