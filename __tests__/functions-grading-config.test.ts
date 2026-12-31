jest.mock('../functions/src/lib/admin', () => ({ initializeApp: jest.fn(), getFirestore: jest.fn() }));

import * as fns from '../functions/src/index';

type Endpoint = {
  timeoutSeconds?: number;
  availableMemoryMb?: number;
  secretEnvironmentVariables?: { key: string }[];
  scheduleTrigger?: { schedule?: string };
};
const endpoint = (fn: unknown): Endpoint => (fn as { __endpoint: Endpoint }).__endpoint;

describe('deployed grading functions', () => {
  test.each(['onSubmissionCreated', 'onSubmissionUpdated'] as const)('%s has a 540s timeout', name => {
    expect(endpoint(fns[name]).timeoutSeconds).toBe(540);
  });

  test.each(['onSubmissionCreated', 'onSubmissionUpdated'] as const)('%s has explicit memory', name => {
    expect(endpoint(fns[name]).availableMemoryMb).toBe(1024);
  });

  test.each(['onSubmissionCreated', 'onSubmissionUpdated'] as const)('%s binds only the Anthropic secret', name => {
    expect(endpoint(fns[name]).secretEnvironmentVariables).toEqual([{ key: 'ANTHROPIC_API_KEY' }]);
  });

  test('the stuck-grading sweep is exported so it deploys', () => {
    expect(endpoint(fns.sweepStuckGrading).scheduleTrigger?.schedule).toBeTruthy();
  });

  test('the stale AI reservation sweep is exported and runs every 15 minutes', () => {
    expect(endpoint(fns.expireStaleReservations).scheduleTrigger?.schedule).toBe('every 15 minutes');
  });
});
