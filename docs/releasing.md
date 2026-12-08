# Releasing while classes are using Scorpio

Real classes are in the app every school day. These rules keep a release from interrupting one.

## Rules

1. **New behaviour ships switched off.** Put it behind a switch that defaults to off (as
   `RAISE_DIAGRAMS` and `CLEAR_CHROME` do), deploy, check it in production yourself, then turn it on.
2. **Deploy after school.** After 4 pm Pacific on a school day, or at the weekend. Never during a
   school morning: Eastern-time classes start at 4:30 am Pacific.
3. **No Firestore rules or data-shape changes while classes are mid-unit** unless a bug forces it.
   Save them for a break, and run `npm run test:security` first.
4. **Run the smoke test before every deploy** (below). CI runs it on every pull request too.
5. **Look at Admin → Errors the morning after a deploy.** Anything new with a release id matching
   the deploy came from it.
6. **One change per deploy** where possible, so a problem points at one cause and the previous
   Vercel deployment can be promoted back without losing anything else.

## Smoke test

```bash
npm run test:e2e
```

Starts the Firebase emulators on their own ports (`firebase.e2e.json`), seeds the demo accounts and
drives a real browser through the flow that must never break: a teacher creates an assignment, a
student in the class turns it in, the teacher sees the submission. It also loads the public pages,
checks the Admin → Errors page, and fails if the app reported any error along the way.

It does not start Cloud Functions, so automatic grading and emails are not covered.

First run on a machine: `npx playwright install chromium`.

## Error reports

Errors in a student's or teacher's browser, and on the server, are stored in the `error_reports`
collection (written by the server only) and listed at `/admin/errors`. Repeats of one problem share
a row and a count. Emails, query strings and long ids are removed before anything is stored, and no
user id is kept.

Set `ERROR_ALERT_EMAIL` in Vercel to get one email the first time a problem appears (and again if
it returns after being marked resolved). Without it, the list still fills; it just does not email.

## Weekly usage

```bash
node tools/weekly-usage.cjs
```

Read-only. Prints a Markdown table per class (students, active, assigned, turned in, awaiting
grade, never turned in) for the Monday review.
