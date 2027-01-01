# Teacher affiliation lookup in the local demo

Phase 3C simulates search and assessment. The server uses a fictional directory and fixed observations. It never sends an applicant to Brave or Anthropic. There is no live mode or vendor credential to configure.

Run `NEXT_PUBLIC_TEACHER_LOOKUP=mock npm run dev:local` from the repository root with the usual local Firebase and Next.js prerequisites. Sign in as the seeded demo administrator described in `tools/seed-emulator-demo.cjs`, then open [Access requests](http://localhost:3100/admin/access). Use only fictional applications.

Select **Run deeper verification** on a pending request. Opening the queue or expanding a request does not start a lookup. The mock directory covers these Demo High School applications.

| Applicant | Expected result | Reason |
| --- | --- | --- |
| Alex Rivera | Strong | One matching teaching role |
| Jordan Kim | Partial | Role missing |
| Sam Chen | Conflicting | Office role listed |
| Taylor Lee | Inconclusive | Multiple listings share the name |

Other schools and unlisted names return no evidence. A match cannot establish who submitted a request. Missing or conflicting records require independent review. Source links point to the simulated citation in the panel.

The lookup does not fill in the staff checklist, change the decision reason, send mail or issue invitations. Manual approval and rejection still require a reason and confirmation. A failed lookup can be retried, and the reviewer can continue without it.

## Boundaries

- The server requires the mock flag, emulator mode, the demo-scorpio project and local Auth and Firestore emulators. Restart without the flag to hide the feature. Public environment flags are fixed at build time.
- The admin endpoint authenticates, audits and rate limits each lookup. It reads the pending request by ID. Only the name, institution and role enter the mock workflow.
- Each server process caches up to 100 results for reuse for five minutes. Refresh bypasses cached results. A changed request gets a new cache key. Concurrent checks of the same version share the in-flight operation. No evidence is written to the application.
- A future paid integration requires separate review of applicant disclosure, provider data handling, source validation, spending limits and cross-instance duplicate suppression. These mocks do not measure real-world verification quality.

Run `npm run test:e2e` for the emulator browser suite. The test configuration enables the mock feature without changing the default application build.
