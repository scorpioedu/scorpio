import { cert, getApp as getDefaultApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import type * as app from 'firebase-admin/app';
import type * as auth from 'firebase-admin/auth';
import type * as firestore from 'firebase-admin/firestore';
import { planAdminInit } from './firebase-emulator';

// Re-export type for external use
export type { firestore, auth, app };

/** Reads `prop` off `service`, binding functions so they keep their receiver when called through the proxy. */
function readBound(service: object, prop: string | symbol): unknown {
  const value = (service as Record<string | symbol, unknown>)[prop];
  return typeof value === 'function' ? value.bind(service) : value;
}

function getApp(): app.App | null {
  if (typeof window !== 'undefined') return null;

  const existing = getApps()[0];
  if (existing) return existing;

  const plan = planAdminInit(process.env);

  if (plan.mode === 'missing') {
    console.error('[firebase-admin] Missing credentials:', {
      hasProjectId: plan.hasProjectId,
      hasClientEmail: plan.hasClientEmail,
      hasPrivateKey: plan.hasPrivateKey
    });
    return null; // Return null instead of throwing to allow routes to handle the error
  }

  const projectId = plan.projectId;
  console.log('[firebase-admin] Initializing for Project:', projectId, plan.mode === 'emulator' ? '(emulator, no credentials)' : '');

  try {
    const initialized = plan.mode === 'emulator'
      ? initializeApp({ projectId })
      : initializeApp({
          credential: cert({
            projectId,
            clientEmail: plan.clientEmail,
            privateKey: plan.privateKey
          }),
          projectId,
        });
    console.log('[firebase-admin] Initialized successfully.');
    return initialized;
  } catch (e: unknown) {
    if (/already exists/.test((e as { message?: string }).message as string)) {
      return getDefaultApp();
    }
    console.error('[firebase-admin] Initialization failed:', e);
    return null;
  }
}

/**
 * Lazy getters for Firebase Admin services.
 */
export const adminDb: firestore.Firestore = new Proxy({} as firestore.Firestore, {
  get: (_, prop) => {
    const app = getApp();
    if (!app) return undefined;
    const service = getFirestore(app);
    return readBound(service, prop);
  }
});

export const adminAuth: auth.Auth = new Proxy({} as auth.Auth, {
  get: (_, prop) => {
    const app = getApp();
    if (!app) return undefined;
    const service = getAuth(app);
    return readBound(service, prop);
  }
});

export const adminFieldWithValue: typeof firestore.FieldValue = new Proxy({} as typeof firestore.FieldValue, {
  get: (_, prop) => {
    const app = getApp();
    if (!app) return undefined;
    return readBound(FieldValue, prop);
  }
});
