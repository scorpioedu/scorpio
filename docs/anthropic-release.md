# AI release checks

Scorpio uses Anthropic Messages with Claude Haiku 5.5 for web requests and automatic grading. The application contains no route to a Google generation service. Firebase Auth, App Check, Firestore and Storage still provide infrastructure. The public research page identifies the model used for the original experiments.

## Configuration

- Set `AI_PROVIDER=claude` in Vercel Production. Set a server-only `ANTHROPIC_API_KEY`. The existing `CLAUDE_API_KEY` alias is accepted by the web app. Never put a key in a public variable, a Git file, the browser or build output.
- Leave `AI_MODEL` unset or use `claude-haiku-5-5`. Leave `NEXT_PUBLIC_AI_PROVIDER` unset. The Next.js config derives a public label. Production builds reject absent or inconsistent provider configuration and missing key material. A build check cannot validate a key with Anthropic.
- Both Firebase grading triggers use the `ANTHROPIC_API_KEY` secret in Secret Manager. Verify an enabled version, service access, and the trigger bindings. Do not log the value. A binding by itself cannot establish that the credential works.
- The Firebase CLI predeploy hook runs before Functions discovery. It generates an ignored `functions/.env.<project-id>` containing only `AI_PROVIDER=claude` when absent. It never overwrites an existing file. If the project file exists without the setting, add it explicitly before deploying. Resolve conflicts in the base or project environment. Use the Firebase CLI so the predeploy check runs.
- Development and CI can build without real credentials. Missing or incorrect provider configuration disables AI calls at runtime. Neither runtime interprets an old Gemini class permission as Anthropic consent. Teachers must explicitly authorize grade drafts for Claude.

## Release sequence after approval

1. Check the deployed project and compare the intended changes with the approved patch. Verify both environments and the secret bindings above. Review the privacy disclosure with the activation plan. Do not put real learner content into deployment tests.
2. Run the web and Functions builds, TypeScript, Jest, security emulators and Chromium onboarding tests. Verify the production guard rejects a missing provider and a legacy provider. Check that the Firebase CLI reads the prepared project file from a clean checkout.
3. Release the two Firebase grading triggers together, then the Vercel site. Verify both active revisions have the intended provider and secret binding. Keep automatic grade drafts disabled unless class permission and provider agree.
4. Check the production disclosure, permission controls and status logs. A routing log records configuration. New internal usage entries identify the provider and model for settlements, including zero-cost failures and estimates. These are separate from provider-confirmed successful requests.
5. If separately approved, check live authentication with synthetic traffic on each runtime and compare aggregate Anthropic and Google generation metrics in a bounded window. Record service, outcome and counts only. Historical project traffic cannot identify the contents or origin of a particular request.

## Failure handling

If an AI check fails, pause rollout, keep AI unavailable and review the binding and configuration. Leave affected written answers for human review. Preserve deterministic scores and already released grades. Avoid reverting to an old revision that defaults to Gemini. Restore an Anthropic-only revision or disable AI while correcting the failure. Never replace a failure with a model call to a different provider.

Previous model comparisons in the migration plan and research pages are historical. This release does not revoke project-level Google credentials, disable infrastructure APIs or remove past usage records.
