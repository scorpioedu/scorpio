import type * as firestore from "firebase-admin/firestore";
import { randomUUID } from 'node:crypto';
import { activeAiProvider, evaluateBudget, getActiveTokenRates, splitSpend, currentUsageMonth } from './budget-policy';

export { getActiveTokenRates };

export const TOKEN_RATES = getActiveTokenRates();

export function estimateMaximumCost(inputBytes: number, outputTokens: number) {
  const rates = getActiveTokenRates();
  return (inputBytes + 1024) * rates.input + outputTokens * rates.output;
}
export async function reserveBudget(db: firestore.Firestore, organizationId: string, type: string, userId: string | undefined, maxCost: number) {
  if (!organizationId || !Number.isFinite(maxCost) || maxCost <= 0) throw new Error('Invalid AI budget reservation');
  const id = randomUUID();
  const orgRef = db.collection('organizations').doc(organizationId);
  const userRef = userId ? db.collection('users').doc(userId) : null;
  const month = new Date().toISOString().slice(0, 7);
  await db.runTransaction(async tx => {
    const org = (await tx.get(orgRef)).data();
    const user = userRef ? (await tx.get(userRef)).data() : null;
    const decision = evaluateBudget(org, user, type, maxCost, month);
    if (!decision.allowed) {
      throw new Error({
        budget_exhausted: 'Insufficient AI balance for this request',
        monthly_cap_reached: 'Monthly AI spend cap reached',
        user_allowance_reached: 'Your monthly AI allowance has been reached',
      }[decision.reason]);
    }
    if (!org) throw new Error('Insufficient AI balance for this request'); // unreachable: evaluateBudget denies a missing org
    const counters: Record<string, string> = { tutor: 'tutorUsageCurrent', notebook: 'aiNotebookUsageCurrent' };
    const counter = counters[type];
    if (userRef && user && counter) {
      const usage = user.usageMonth === month ? (user[counter] || 0) : 0;
      tx.update(userRef, { ...(user.usageMonth !== month ? { tutorUsageCurrent: 0, aiNotebookUsageCurrent: 0 } : {}), usageMonth: month, [counter]: usage + 1 });
    }
    tx.update(orgRef, { aiUsageReserved: (org.aiUsageReserved || 0) + maxCost });
    tx.create(db.collection('ai_reservations').doc(id), { organizationId, userId: userId || null, type, maxCost, createdAt: new Date(), status: 'pending' });
  });
  return id;
}
export async function settleBudget(db: firestore.Firestore, id: string, inputTokens: number, outputTokens: number) {
  if (![inputTokens,outputTokens].every(n=>Number.isFinite(n)&&n>=0)) throw new Error('Invalid provider usage');
  await db.runTransaction(async tx => {
    const ref = db.collection('ai_reservations').doc(id);
    const reservation = (await tx.get(ref)).data();
    if (!reservation || reservation.status !== 'pending') return;
    const orgRef = db.collection('organizations').doc(reservation.organizationId);
    const org = (await tx.get(orgRef)).data();
    if (!org) throw new Error('Network missing during usage settlement');
    const rates = getActiveTokenRates();
    const costCents = inputTokens * rates.input + outputTokens * rates.output;
    const month = currentUsageMonth();
    const spend = splitSpend(org, costCents, month);
    const sameFreeMonth = org.aiFreeMonth === month;
    const sameUsageMonth = org.aiUsageMonth === month;
    const bonusExpired = (org.aiBonusCents || 0) > 0 && isExpired(org.aiBonusExpiresAt);
    tx.update(orgRef, {
      aiUsageReserved: Math.max(0, (org.aiUsageReserved || 0) - reservation.maxCost),
      aiUsageMonth: month,
      aiUsageCurrent: (sameUsageMonth ? (org.aiUsageCurrent || 0) : 0) + costCents,
      aiUsageTotalCents: (org.aiUsageTotalCents || 0) + costCents,
      aiFreeMonth: month,
      aiFreeUsedCents: (sameFreeMonth ? (org.aiFreeUsedCents || 0) : 0) + spend.free,
      aiBonusCents: bonusExpired ? 0 : (org.aiBonusCents || 0) - spend.bonus,
      aiPaidCents: (org.aiPaidCents || 0) - spend.paid,
      lastAiUsageAt: new Date(),
    });
    if (bonusExpired) {
      tx.create(orgRef.collection('credit_ledger').doc(`expire-${id}`), {
        kind: 'expire', bucket: 'bonus', cents: -(org.aiBonusCents || 0), reason: 'Bonus credit expired', createdAt: new Date(),
      });
    }
    tx.update(ref, { status: 'settled', costCents, spend, settledAt: new Date() });
    tx.create(db.collection('usage_analytics').doc(id), { ...activeAiProvider(), organizationId: reservation.organizationId, userId: reservation.userId, type: reservation.type, inputTokens, outputTokens, costCents, spend, timestamp: new Date() });
  });
}

function isExpired(value: unknown): boolean {
  if (!value) return false;
  const v = value as { toMillis?: () => number };
  const ms = typeof value === 'string' ? Date.parse(value) : typeof v.toMillis === 'function' ? v.toMillis() : value instanceof Date ? value.getTime() : NaN;
  return Number.isFinite(ms) && ms <= Date.now();
}

export const STALE_RESERVATION_MS = 30 * 60 * 1000;

/** Expire pending reservations older than 30 minutes, releasing their hold (floor 0). Idempotent. */
export async function releaseStaleReservations(db: firestore.Firestore, now: Date = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - STALE_RESERVATION_MS);
  let expired = 0;
  for (let page = 0; page < 10; page++) {
    const stale = await db.collection('ai_reservations').where('status', '==', 'pending').where('createdAt', '<', cutoff).limit(200).get();
    if (stale.empty) break;
    for (const doc of stale.docs) {
      const released = await db.runTransaction(async tx => {
        const ref = db.collection('ai_reservations').doc(doc.id);
        const reservation = (await tx.get(ref)).data();
        if (!reservation || reservation.status !== 'pending') return false;
        const orgRef = db.collection('organizations').doc(reservation.organizationId);
        const org = (await tx.get(orgRef)).data();
        if (org) tx.update(orgRef, { aiUsageReserved: Math.max(0, (org.aiUsageReserved || 0) - reservation.maxCost) });
        tx.update(ref, { status: 'expired', expiredAt: new Date() });
        return true;
      });
      if (released) expired++;
    }
    if (stale.size < 200) break;
  }
  return expired;
}
