> Historical comparison only. The dual-provider instructions below are retired. Use [Anthropic release checks](anthropic-release.md) for current configuration.

# Moving Scorpio's AI from Gemini to Claude Haiku 5.5

Branch `claude/claude-migration`, cut from `origin/main` (5fe351a0). Written 7 Dec 2026.

## Why

Google's Gemini API terms (and Vertex AI's) bar apps "directed towards or likely to be accessed by"
under-18s. Anthropic's terms allow products for minors with safeguards. Claude Haiku 5.5 is also
cheaper per token ($0.10 / $0.50 per 1M against Gemini's $0.75 / $3.75, doubling on 1 Jan 2027), and
held the no-direct-answer rule in a 125-reply run of the paper's test battery.

## The rule that keeps prod safe

Everything ships behind one server-side switch, `AI_PROVIDER`:

- unset or `gemini`: today's behaviour, byte for byte. This is the default.
- `claude`: every AI call, the token rates and the billing labels use Claude.

So deploying this branch changes nothing until the switch is flipped, and flipping it back is the
rollback. Existing tests must keep passing untouched with the switch unset; that is the proof that
the default path did not move. The Gemini code is removed in a later change, after a soak period.

## Where the AI lives (from the map)

| Path | Transport today | Used by |
|---|---|---|
| `src/lib/ai/config.ts` `model.generateContent` / `model.startChat` | raw REST to `gemini-3.8-flash` | every Next.js AI function |
| `functions/src/grading.ts` `gradeResponseAI` | `@google/genai` on Vertex, no key | Cloud Function grading |
| `tools/grading-eval/run-eval.ts` | raw REST | the live grading eval |

Raise and the other functions that sit on `model`:

| Function | Route | Shape |
|---|---|---|
| `explainPhysicsConcept` | `/api/student/tutor` | one user turn, 1024 tokens |
| `helpSolveProblem` (with assignment context) | `/api/student/tutor` | one user turn, 1024 tokens |
| `assistTeacher` | `/api/teacher/raise` | one user turn, 2048 tokens |
| landing / Test Raise | `/api/chat/landing` | one user turn, 512 or 1024 tokens |
| `getNotebookAssistantResponse` | `/api/notebook/chat` | `startChat` with role history |
| `getNavigationResponse` | `/api/chat` | plain text |
| `getNetworkLimitsHelp` | `/api/chat/limits` | plain text |
| research respond | `/api/research/respond` | explain or solve at a chosen level |
| diagram replies (`RAISE_DIAGRAMS=on`) | tutor, teacher, landing | fenced diagram blocks, audited |
| `gradeResponse` | `/api/grade` | JSON, system instruction |
| `synthesizeRubric` | `/api/ai/synthesize-rubric` | markdown |
| `generateAssignmentQuestions` | `/api/ai/generate` | JSON, up to 8192 tokens, LaTeX in strings |
| `parseQuestionsFromText` | `/api/ai/parse` | JSON array |
| `checkAnswers` | content pipeline | JSON, fails open to "unchecked" |
| `generateStudentPortfolio` | `/api/teacher/network/portfolio` | JSON, silent defaults |
| `generateProblems` / solver / diagram repair | `/api/admin/content/generate` | JSON |
| `gradeResponseAI` | Cloud Function triggers | JSON, system instruction |

No caller streams, sends images or PDFs, or uses a response schema.

## Design

### 1. Claude adapter behind the existing interface

Callers keep calling `model.generateContent` / `model.startChat` and keep reading
`response.text()`, `usageMetadata.promptTokenCount` / `candidatesTokenCount` and
`candidates[0].finishReason`. Only the transport inside `config.ts` branches on `AI_PROVIDER`.
The Claude transport lives in a new `src/lib/ai/provider-claude.ts` and uses `@anthropic-ai/sdk`.

Everything before and after the transport stays shared and unchanged: PII scrubbing of every text
part, the 100,000-byte input cap, the org check, budget reservation and settlement, and the
`AiProviderError` / `AiInputError` / `AiBudgetError` taxonomy.

Request mapping:

- model `claude-haiku-5-5`, overridable with `AI_MODEL`; key from `ANTHROPIC_API_KEY`, else `CLAUDE_API_KEY`
- `systemInstruction` becomes `system`
- `contents` become `messages`: role `model` becomes `assistant`, a missing role is `user`,
  consecutive same-role turns are merged, leading assistant turns are folded so the first turn is a user turn
- `maxOutputTokens` becomes `max_tokens` (same clamp: default 2048, ceiling 8192)
- `thinking: {type: "disabled"}`, matching today's thinking budget of 0
- temperature, `safetySettings`, `thinkingConfig` and any other `generationConfig` key are not sent.
  Haiku 5.5 rejects a non-default temperature with a 400.
- `responseMimeType: "application/json"`: Claude has no such switch and Haiku 5.5 rejects assistant
  prefill. The adapter appends a short "reply with the JSON only, no code fence, no commentary" line
  to `system`, and the reply text has any surrounding code fence stripped. The callers' tolerant
  parsers stay as the safety net.

Response mapping:

- `text()` joins the text blocks
- usage: `promptTokenCount = input_tokens + cache_creation_input_tokens + cache_read_input_tokens`,
  `candidatesTokenCount = output_tokens`, `thoughtsTokenCount = 0`
- `stop_reason` `max_tokens` becomes `MAX_TOKENS`, `refusal` becomes `SAFETY`, anything else `STOP`

Errors and timing: 60 s overall ceiling as today; the SDK may retry once on 429, 5xx and connection
errors. SDK errors become `AiProviderError` with the status only, never the body. Budget is settled
on every failure path exactly as the Gemini path does. The SDK is built so that jest spies on
`global.fetch` still intercept it, and the client is created lazily so a missing key fails at call
time, not at import.

### 2. Rates and billing labels

`functions/src/budget-policy.ts` `getActiveTokenRates` returns Claude Haiku 5.5 rates
($0.10 / $0.50 per 1M, no date step) when `AI_PROVIDER=claude`, and today's Gemini schedule
otherwise. `functions/src/billing.ts` labels events with the active vendor and model.
`metering.ts` `TOKEN_RATES` is frozen at module load; check its users.

### 3. Cloud Function grading

`functions/src/grading.ts` gets the same switch. The Claude path uses `@anthropic-ai/sdk` with a
`defineSecret("ANTHROPIC_API_KEY")` on both submission triggers, created lazily. Because the secret
is declared whatever `AI_PROVIDER` says, it must exist in Firebase before the first functions deploy
of this code, even with the switch unset: `firebase deploy --only functions` stops (or prompts for a
value) if it does not. A placeholder value is fine while the switch is unset, since the Gemini path
never reads it (Rollout step 1).

Functions read their own `AI_PROVIDER` from `process.env`, which Firebase fills from
`functions/.env.scorpio-srs` (or `functions/.env`) in the directory being deployed. Those files are
gitignored, so a deploy from a `git archive` or a fresh worktree has none and grades with Gemini.
Copy the file in before deploying, as the `.vercel` folder is copied. Each instance logs
`Grading AI provider` with the provider on its first grading and whenever it changes; check that
log after every functions deploy to catch a split between Vercel and Functions.

### 4. Live check of every function on Claude

A gated live test (`RUN_CLAUDE_LIVE=1 npm run test:live`, never in public CI) calls each function in the table above against
the real API with `AI_PROVIDER=claude` and asserts on real content, not just "no error": no final
answer on a problem whose context holds the answer key, valid parsed JSON with the expected fields,
a `MAX_TOKENS` report on a forced cut-off, diagram blocks that survive the audit, and so on.

### 5. Wording that names the provider

Separate from the code, to ship with the cutover and not before: privacy page, class-settings
disclosure, pricing and plan cards, FAQ, billing screens, the cost calculator, the landing and
limits prompts. Client and server display code reads `NEXT_PUBLIC_AI_PROVIDER`, which nobody sets
by hand: `next.config.mjs` derives it from `AI_PROVIDER` at build time
(`src/lib/ai/provider-env.cjs`) and fails the build if a conflicting value is set. The wording
therefore always matches the provider that is billed and receives the text, and because it is
inlined at build, any change to `AI_PROVIDER` needs a redeploy (which Vercel requires anyway). The research page's study facts ("Baseline Gemini 3.8 Flash") stay. The
sustainability page's energy figures are Gemini-specific and need the owner's decision.

## Rollout

1. Before any functions deploy of this code, create the Firebase secret:
   `firebase functions:secrets:set ANTHROPIC_API_KEY` (a placeholder value is fine while
   `AI_PROVIDER` is unset). Without it the functions deploy fails secret validation.
2. Merge and deploy with `AI_PROVIDER` unset in Vercel and in the functions env file. Nothing
   changes. Do not set `NEXT_PUBLIC_AI_PROVIDER` anywhere.
3. Set the real `ANTHROPIC_API_KEY` in Vercel and as the Firebase secret (new version).
4. Flip `AI_PROVIDER=claude` in Vercel and in `functions/.env.scorpio-srs`, then redeploy both.
   The Vercel rebuild moves the wording with the switch. Confirm the functions log shows
   `Grading AI provider` `{ provider: "claude" }`.
5. Watch `pending_review` grading volume and 502s. Roll back by unsetting the switch in both places
   and redeploying both; the wording follows on the rebuild.
6. After a soak, remove the Gemini path and rotate the Gemini key.

## Figures measured on Claude (8 Dec 2026)

All of these apply only when the switch is `claude`; the Gemini figures are unchanged.

- **Rates.** $0.10 input and $0.50 output per 1M tokens for prompts up to 100K tokens (above that,
  $0.50 and $2.50). Scorpio caps input at 100,000 bytes, well under 100K tokens, so the higher tier
  never applies. Prompt caching ($0.125 write, $0.01 read) is not used.
- **Average hint.** Production measured 648 input and 183 output tokens on Gemini. The same 25 Raise
  prompts used 768 / 257 tokens on Gemini 3.8 Flash and 1,178 / 329 on Haiku 5.5, so the Claude mix
  is the production mix scaled by 1.534 and 1.280: 994 input and 234 output tokens. A hint costs
  about 0.022 cents (a fiftieth of a cent), about 4,600 hints per dollar, against about 850 on
  Gemini today. Re-measure from real usage once Claude has run in production.
- **Grading accuracy.** 98.7% in band on the 50 labelled answers, 3 runs each
  (`tools/grading-eval/claude-report.md`), against 99.3% on Gemini. 9 of 9 injections caught, no
  false reviews, no errors, but 4 cases moved by 2 points or more between runs (none on Gemini).
- **Energy and water.** Anthropic publishes no figure per request. Independent estimates for its
  small models run from about 0.02 Wh (CLEER, Sustainable AI Group, Sep 2026, accelerator only) to
  about 1 Wh for a short prompt (Jegham et al., arXiv 2505.09598, Claude 3.5 Haiku treated as a
  large model). The site uses 0.30 Wh per hint and 0.60 Wh per graded submission as stated
  assumptions. Water: 0.30 Wh at the 0.18 L/kWh on-site rate Jegham et al. use for AWS is about
  0.05 mL; the site says "under 0.1 mL". Anthropic's statements quoted on the site are from
  anthropic.com/news/covering-electricity-price-increases (11 Feb 2026) and
  anthropic.com/policy/infrastructure. All wording lives in `footprint` in
  `src/lib/ai/provider-info.ts`.

## Behaviour that exists on Claude only

Found in the live runs on Haiku and fixed behind the switch, so Gemini's prompts and replies are
untouched:

- **Diagram syntax rules.** Haiku lost about 60% of its diagrams to the audit on prompts where Gemini
  lost none. `CLAUDE_DIAGRAM_SYNTAX` in `src/lib/diagram/prompt.ts` is appended to the diagram
  reference on Claude and brought that to 3 of 38 (8 Dec 2026, nine prompts).
- **One diagram repair.** A tutor or Try AI reply whose diagram still fails the audit is sent back
  once with the renderer's messages (`src/lib/diagram/repair.ts`, `src/lib/ai/diagram-repair.ts`).
  The repair must be the same kind of diagram with no new arrows or labels, the audit has the last
  word, and any failure leaves the reply without the diagram, as before. The call is limited to 15
  seconds. In Raise it is billed as type `diagram-repair`, so it costs money but is not counted as
  a second hint against a student's allowance; on Try AI it stays on the landing budget.
- **Name mask.** Haiku sometimes greets a student with the scrub placeholder ("Hi [NAME]"); tutor
  replies have it removed.
- **Answer keys.** The question generator is told to write plain keys for choice and short-answer
  questions. (Two fixes here apply to both providers because they only act on keys that were
  already unusable: a choice key carrying an explanation is reduced to the option it names, and a
  short-answer key that is a scoring guide is left unchecked instead of flagged.)
- **Rubric writer.** 2,048 output tokens instead of 1,024; Haiku's guides were cut off.
- **Research page.** A "Since the study" section with the Haiku check (25 questions at FULL, same
  automated scoring, no expert rating). The study's own figures stay as published.

Trying it locally: start the emulators with `firebase.e2e.json`, seed with
`tools/seed-emulator-demo.cjs`, and run `next dev` with `AI_PROVIDER=claude RAISE_DIAGRAMS=on` and a
Claude key in `.env.local`.

## Not in this change

- Removing Gemini code or renaming the `Gemini*` types. Gemini stays as the default path.
- Re-measuring the average hint from real Claude usage (today's figure is scaled from Gemini's).
- A route time limit: on Claude a reply can take up to about 75 seconds in the worst case (60 for
  the reply, 15 for a repair). No route sets `maxDuration`.
- The paper's expert rating on Claude, and the research page's study figures, which describe the
  Gemini study and stay as published.
