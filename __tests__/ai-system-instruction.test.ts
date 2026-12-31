jest.mock('../src/lib/firebase-admin', () => ({ adminDb: {} }));
jest.mock('../functions/src/metering', () => ({
  reserveBudget: jest.fn(),
  settleBudget: jest.fn(),
  estimateMaximumCost: jest.fn(() => 0),
}));
import { model } from '../src/lib/ai/config';
import { billingContext } from '../src/lib/billing-context';

const okResponse = () => Response.json({ content: [{ type: 'text', text: 'hi' }] });
beforeAll(() => {
  process.env.AI_PROVIDER = 'claude';
  process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
});
afterEach(() => jest.restoreAllMocks());

const send = (request: Parameters<typeof model.generateContent>[0]) => billingContext.run({ type: 'research', organizationId: '' }, () => model.generateContent(request));
const sentPayload = (spy: jest.SpyInstance) => JSON.parse((spy.mock.calls[0][1] as { body: string }).body);

describe('model.generateContent systemInstruction', () => {
  test('a string systemInstruction is sent as a system-instruction part', async () => {
    const spy = jest.spyOn(global, 'fetch').mockResolvedValue(okResponse());
    await send({ systemInstruction: 'Be strict.', contents: [{ role: 'user', parts: [{ text: 'hello' }] }] });
    expect(sentPayload(spy).system).toBe('Be strict.');
  });

  test('requests without one send no systemInstruction field', async () => {
    const spy = jest.spyOn(global, 'fetch').mockResolvedValue(okResponse());
    await send('hello');
    expect('system' in sentPayload(spy)).toBe(false);
  });
});
