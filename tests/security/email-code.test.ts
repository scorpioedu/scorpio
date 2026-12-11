import { NextRequest } from 'next/server';
import * as admin from 'firebase-admin';

const verified = new Set<string>();
const sent: Record<string, string> = {};
let sendFails = false;
jest.mock('../../src/lib/firebase-admin', () => {
  const admin = jest.requireActual<typeof import('firebase-admin')>('firebase-admin');
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Emulator required');
  if (!admin.apps.length) admin.initializeApp({ projectId: 'demo-scorpio-security' });
  return {
    adminDb: admin.firestore(),
    adminFieldWithValue: admin.firestore.FieldValue,
    adminAuth: {
      // A `gm-` token signs in with a personal (Gmail) address; any other with a school-style one.
      verifyIdToken: async (token: string) => ({ uid: token, email: `${token}@${token.startsWith('gm-') ? 'gmail.com' : 'example.test'}`, email_verified: verified.has(token) }),
      updateUser: async (uid: string) => { verified.add(uid); },
    },
  };
});
jest.mock('../../src/lib/email-code-mail', () => ({
  sendCodeEmail: async (to: string, code: string) => {
    if (sendFails) throw new Error('mail down');
    sent[to.split('@')[0]] = code;
  },
}));

import { POST as send } from '../../src/app/api/auth/email-code/route';
import { POST as verify } from '../../src/app/api/auth/email-code/verify/route';
import { MAX_ATTEMPTS } from '../../src/lib/email-code';
import { adminDb } from '../../src/lib/firebase-admin';

const req = (path: string, user: string, body: unknown) =>
  new NextRequest(`http://localhost/api/auth/${path}`, { method: 'POST', headers: { Authorization: `Bearer ${user}` }, body: JSON.stringify(body) });
const start = (user: string, body: unknown = { role: 'student', name: 'Sam' }) => send(req('email-code', user, body));
const check = (user: string, otp: string) => verify(req('email-code/verify', user, { otp }));
const wrong = (code: string) => (code === '000000' ? '111111' : '000000');
const profile = async (uid: string) => (await adminDb.collection('users').doc(uid).get()).data();
const record = (uid: string) => adminDb.collection('emailCodes').doc(uid);

beforeAll(async () => {
  await adminDb.collection('users').doc('ect').set({ role: 'teacher', organizationId: 'ecorg' });
  await adminDb.collection('courses').doc('ecc').set({ teacherId: 'ect', organizationId: 'ecorg', code: 'ECCLASS' });
});
afterAll(async () => { await Promise.all(admin.apps.filter(Boolean).map((app) => app!.delete())); });

test('no profile exists until the emailed code is entered, and the code is not stored readably', async () => {
  const res = await start('gm-ok', { role: 'student', name: 'Sam', code: 'ECCLASS' });
  expect(await res.json()).toEqual({ status: 'sent', email: 'gm-ok@gmail.com', resendInSeconds: 60, role: 'student' });
  expect(await profile('gm-ok')).toBeUndefined();
  expect(JSON.stringify((await record('gm-ok').get()).data())).not.toContain(sent['gm-ok']);

  expect((await check('gm-ok', wrong(sent['gm-ok']))).status).toBe(400);
  expect(verified.has('gm-ok')).toBe(false);

  const ok = await check('gm-ok', sent['gm-ok']);
  expect(await ok.json()).toEqual({ status: 'registered', role: 'student' });
  expect(verified.has('gm-ok')).toBe(true);
  expect(await profile('gm-ok')).toMatchObject({ email: 'gm-ok@gmail.com', courseId: 'ecc', organizationId: 'ecorg' });
  expect((await record('gm-ok').get()).exists).toBe(false);
});

test(`${MAX_ATTEMPTS} wrong tries cancel the code`, async () => {
  await start('ec-guess');
  for (let i = 0; i < MAX_ATTEMPTS; i++) expect((await check('ec-guess', wrong(sent['ec-guess']))).status).toBe(400);
  const res = await check('ec-guess', sent['ec-guess']);
  expect(res.status).toBe(400);
  expect((await res.json()).error).toMatch(/expired/);
  expect(await profile('ec-guess')).toBeUndefined();
});

test('reopening after a code has expired or locked sends a new one', async () => {
  await start('ec-dead');
  for (const dead of [{ expiresAt: new Date(Date.now() - 1000) }, { attempts: MAX_ATTEMPTS }]) {
    await record('ec-dead').update({ ...dead, sentAt: 0 });
    delete sent['ec-dead'];
    await start('ec-dead', {});
    expect(sent['ec-dead']).toMatch(/^\d{6}$/);
  }
});

test('an expired code, and a code issued to another address, are refused', async () => {
  await start('ec-old');
  await record('ec-old').update({ expiresAt: new Date(Date.now() - 1000) });
  expect((await check('ec-old', sent['ec-old'])).status).toBe(400);
  await start('ec-moved');
  await record('ec-moved').update({ email: 'someone-else@example.test' });
  expect((await check('ec-moved', sent['ec-moved'])).status).toBe(400);
});

test('reopening the page keeps a live code; resend waits out the cooldown, then replaces it', async () => {
  await start('ec-again');
  const first = sent['ec-again'];
  delete sent['ec-again'];
  expect((await (await start('ec-again', { resend: true })).json()).resendInSeconds).toBeLessThanOrEqual(60);
  expect(sent['ec-again']).toBeUndefined();
  await record('ec-again').update({ sentAt: 0 });
  expect((await (await start('ec-again', {})).json()).resendInSeconds).toBe(0);
  expect(sent['ec-again']).toBeUndefined();
  await start('ec-again', { resend: true });
  const second = sent['ec-again'];
  if (second !== first) expect((await check('ec-again', first)).status).toBe(400);
  expect((await check('ec-again', second)).status).toBe(200);
});

test('bad codes are refused before any email, and a failed send can be retried at once', async () => {
  expect((await start('ec-badclass', { role: 'student', name: 'Sam', code: 'NOPE' })).status).toBe(400);
  expect((await start('ec-noinvite', { role: 'teacher', name: 'Tee' })).status).toBe(400);
  expect(sent['ec-badclass']).toBeUndefined();
  expect(sent['ec-noinvite']).toBeUndefined();
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  sendFails = true;
  expect((await start('ec-down')).status).toBe(502);
  sendFails = false;
  expect((await start('ec-down')).status).toBe(200);
  expect(sent['ec-down']).toMatch(/^\d{6}$/);
  jest.restoreAllMocks();
});

test('nothing stored to resume, an existing profile, and an already verified address', async () => {
  const empty = await start('ec-empty', {});
  expect(empty.status).toBe(409);
  expect((await empty.json()).needsDetails).toBe(true);
  expect((await start('ect')).status).toBe(400);
  verified.add('ec-reset');
  expect(await (await start('ec-reset')).json()).toEqual({ status: 'registered', role: 'student' });
  expect(sent['ec-reset']).toBeUndefined();
});

test('a student with a class code and a school address joins without a code, unverified', async () => {
  const res = await start('ec-school', { role: 'student', name: 'Sam', code: 'ECCLASS' });
  expect(await res.json()).toEqual({ status: 'registered', role: 'student' });
  expect(sent['ec-school']).toBeUndefined();
  expect(verified.has('ec-school')).toBe(false);
  expect(await profile('ec-school')).toMatchObject({ email: 'ec-school@example.test', courseId: 'ecc', organizationId: 'ecorg' });
  expect((await record('ec-school').get()).exists).toBe(false);
});

test('a student stuck waiting for a code that never came joins on their next visit', async () => {
  await record('ec-stuck').set({ email: 'ec-stuck@example.test', pending: { role: 'student', name: 'Sam', code: 'ECCLASS' }, codeHash: 'x', attempts: 0, sentAt: 0, expiresAt: new Date(Date.now() + 60_000) });
  expect(await (await start('ec-stuck', {})).json()).toEqual({ status: 'registered', role: 'student' });
  expect(await profile('ec-stuck')).toMatchObject({ courseId: 'ecc' });
});

test('a school address still needs a code without a class code, for a teacher, or with a wrong class code', async () => {
  expect((await (await start('ec-noclass', { role: 'student', name: 'Sam' })).json()).status).toBe('sent');
  expect(await profile('ec-noclass')).toBeUndefined();
  expect((await start('ec-wrongclass', { role: 'student', name: 'Sam', code: 'NOPE' })).status).toBe(400);
  expect(await profile('ec-wrongclass')).toBeUndefined();
  expect((await start('ec-teach', { role: 'teacher', name: 'Tee', code: 'ECCLASS' })).status).toBe(400);
  expect(await profile('ec-teach')).toBeUndefined();
});

test('a stuck student with no class code joins by sending just the class code', async () => {
  expect((await (await start('ec-blank', { role: 'student', name: 'Alex', code: '' })).json()).status).toBe('sent');
  expect(await (await start('ec-blank', { code: 'ECCLASS' })).json()).toEqual({ status: 'registered', role: 'student' });
  expect(await profile('ec-blank')).toMatchObject({ displayName: 'Alex', courseId: 'ecc', organizationId: 'ecorg' });
  expect(verified.has('ec-blank')).toBe(false);
  expect((await record('ec-blank').get()).exists).toBe(false);
});

test('a class code alone is refused when wrong, empty, for a teacher, or with nothing stored', async () => {
  await start('ec-alone', { role: 'student', name: 'Alex' });
  expect((await start('ec-alone', { code: 'NOPE' })).status).toBe(400);
  expect((await start('ec-alone', { code: '  ' })).status).toBe(400);
  expect(await profile('ec-alone')).toBeUndefined();
  await record('ec-tstuck').set({ email: 'ec-tstuck@example.test', pending: { role: 'teacher', name: 'Tee', code: 'X' }, codeHash: 'x', attempts: 0, sentAt: 0, expiresAt: new Date(Date.now() + 60_000) });
  expect((await start('ec-tstuck', { code: 'ECCLASS' })).status).toBe(400);
  expect(await profile('ec-tstuck')).toBeUndefined();
  expect((await start('ec-nothing', { code: 'ECCLASS' })).status).toBe(409);
});

test('on a personal address a class code alone is saved, and the emailed code is still needed', async () => {
  await start('gm-alone', { role: 'student', name: 'Alex' });
  const first = sent['gm-alone'];
  expect((await (await start('gm-alone', { code: 'ECCLASS' })).json()).status).toBe('sent');
  expect(sent['gm-alone']).toBe(first);
  expect(await profile('gm-alone')).toBeUndefined();
  expect((await record('gm-alone').get()).data()?.pending).toMatchObject({ code: 'ECCLASS' });
  expect(await (await check('gm-alone', first)).json()).toMatchObject({ status: 'registered' });
  expect(await profile('gm-alone')).toMatchObject({ courseId: 'ecc' });
});
