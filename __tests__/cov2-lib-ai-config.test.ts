/**
 * Branch coverage for model.generateContent / model.startChat in src/lib/ai/config.ts.
 * fetch and the metering functions are mocked; no real service is contacted.
 */
const mockReserve = jest.fn();
const mockSettle = jest.fn();
jest.mock('../src/lib/firebase-admin', () => ({ adminDb: { kind: 'db' } }));
jest.mock('../functions/src/metering', () => ({
  reserveBudget: (...a: unknown[]) => mockReserve(...a),
  settleBudget: (...a: unknown[]) => mockSettle(...a),
  estimateMaximumCost: jest.fn(() => 42),
}));

import { model } from '../src/lib/ai/config';
import { billingContext } from '../src/lib/billing-context';
import { AiBudgetError, AiInputError, AiProviderError } from '../src/lib/ai/errors';

const okResponse = (body: unknown) => Response.json(body);
const goodBody = {
  content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }],
  usage: { input_tokens: 3, output_tokens: 4 },
};

const ENV = ['ANTHROPIC_API_KEY', 'CLAUDE_API_KEY', 'AI_PROVIDER'] as const;
const saved: Record<string, string | undefined> = {};
let fetchSpy: jest.SpyInstance;

beforeEach(() => {
  mockReserve.mockReset().mockResolvedValue('res-1');
  mockSettle.mockReset().mockResolvedValue(undefined);
  ENV.forEach(k => { saved[k] = process.env[k]; });
  process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
  delete process.env.CLAUDE_API_KEY;
  process.env.AI_PROVIDER = 'claude';
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  fetchSpy = jest.spyOn(global, 'fetch').mockImplementation(async () => okResponse(goodBody));
});
afterEach(() => {
  ENV.forEach(k => { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; });
  jest.restoreAllMocks();
});

const inOrg = <T>(fn: () => Promise<T>, extra: Partial<{ type: string; userId: string; scrubNames: string[] }> = {}) =>
  billingContext.run({ type: 'grading', organizationId: 'org1', userId: 'u1', ...extra }, fn);
const asResearch = <T>(fn: () => Promise<T>) => billingContext.run({ type: 'research', organizationId: '' }, fn);
const body = () => JSON.parse((fetchSpy.mock.calls[0][1] as { body: string }).body);

describe('request construction', () => {
  it('rejects when the server key is not configured', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    await expect(asResearch(() => model.generateContent('hi'))).rejects.toThrow('Set the server-only ANTHROPIC_API_KEY');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('turns string entries in contents into text parts and keeps content objects', async () => {
    await asResearch(() => model.generateContent({ contents: ['plain', { role: 'user', parts: [{ text: 'obj' }] }] }));
    expect(body().messages).toEqual([{ role: 'user', content: 'plain\n\nobj' }]);
  });

  it('uses req.prompt when there are no contents', async () => {
    await asResearch(() => model.generateContent({ prompt: 'from prompt' }));
    expect(body().messages).toEqual([{ role: 'user', content: 'from prompt' }]);
  });

  it('sends empty contents when neither contents nor prompt are given', async () => {
    await asResearch(() => model.generateContent({}));
    expect(body().messages).toEqual([]);
  });

  it('treats a null request like an empty options object', async () => {
    await asResearch(() => model.generateContent(null as never));
    const sent = body();
    expect(sent.messages).toEqual([]);
    expect(sent.max_tokens).toBe(2048);
    expect('system' in sent).toBe(false);
  });

  it('wraps a bare string request as a single text part', async () => {
    await asResearch(() => model.generateContent('bare'));
    expect(body().messages).toEqual([{ role: 'user', content: 'bare' }]);
  });

  it('caps output tokens and drops unsupported legacy options', async () => {
    await asResearch(() => model.generateContent({
      contents: ['x'], generationConfig: { maxOutputTokens: 99999, temperature: 0.1 },
      safetySettings: [{ category: 'X', threshold: 'Y' }],
    }));
    expect(body().max_tokens).toBe(8192);
    expect(body()).not.toHaveProperty('temperature');
    expect(body()).not.toHaveProperty('safetySettings');
  });

  it('keeps a smaller requested token budget', async () => {
    await asResearch(() => model.generateContent({ contents: ['x'], generationConfig: { maxOutputTokens: 100 } }));
    expect(body().max_tokens).toBe(100);
  });
});

describe('PII scrubbing', () => {
  const MAIL = 'kid@school.edu';
  const PHONE = '555-123-4567';

  it('masks emails only at the default contact level', async () => {
    await asResearch(() => model.generateContent({ contents: [{ parts: [{ text: `${MAIL} ${PHONE}` }] }] }));
    expect(body().messages[0].content).toBe(`[EMAIL] ${PHONE}`);
  });

  it('also masks phone numbers at the full level', async () => {
    await asResearch(() => model.generateContent({ scrubLevel: 'full', contents: [{ parts: [{ text: `${MAIL} ${PHONE}` }] }] }));
    expect(body().messages[0].content).toBe('[EMAIL] [PHONE]');
  });

  it('masks names supplied through the billing context', async () => {
    await inOrg(() => model.generateContent({ contents: [{ parts: [{ text: 'Zebediah asked' }] }] }), { scrubNames: ['Zebediah'] });
    expect(body().messages[0].content).not.toContain('Zebediah');
  });

  it('omits non-text parts, null parts and null contents', async () => {
    const inline = { inlineData: { mimeType: 'image/png', data: 'AAA' } };
    await asResearch(() => model.generateContent({ contents: [{ parts: [inline, null as never, { text: 5 as never }] }, null as never] }));
    expect(body().messages).toEqual([]);
  });

  it('omits contents without a parts array', async () => {
    await asResearch(() => model.generateContent({ contents: [{ role: 'user' } as never] }));
    expect(body().messages).toEqual([]);
  });

  it('scrubs an object systemInstruction and a string one', async () => {
    await asResearch(() => model.generateContent({ contents: ['x'], systemInstruction: { parts: [{ text: `mail ${MAIL}` }] } }));
    expect(body().system).toBe('mail [EMAIL]');
    fetchSpy.mockClear();
    await asResearch(() => model.generateContent({ contents: ['x'], systemInstruction: `mail ${MAIL}` }));
    expect(body().system).toBe('mail [EMAIL]');
  });
});

describe('gating and budget', () => {
  it('requires an organization unless the call is a research call', async () => {
    await expect(model.generateContent('x')).rejects.toThrow('An authenticated network is required for AI');
    await expect(billingContext.run({ type: 'grading', organizationId: '' }, () => model.generateContent('x')))
      .rejects.toThrow('An authenticated network is required for AI');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects oversized conversations before any budget is reserved', async () => {
    const big = 'lorem ipsum '.repeat(9100);
    await expect(inOrg(() => model.generateContent(big))).rejects.toBeInstanceOf(AiInputError);
    expect(mockReserve).not.toHaveBeenCalled();
  });

  it.each([
    'grading', 'ai-generate', 'ai-parse', 'ai-rubric', 'navigation',
    'notebook', 'portfolio', 'teacher_raise', 'tutor',
  ])('reserves and settles exactly once per provider call for %s', async (type) => {
    const res = await inOrg(() => model.generateContent('x'), { type });
    expect(mockReserve).toHaveBeenCalledTimes(1);
    expect(mockReserve).toHaveBeenCalledWith({ kind: 'db' }, 'org1', type, 'u1', 42);
    expect(mockSettle).toHaveBeenCalledTimes(1);
    expect(mockSettle).toHaveBeenCalledWith({ kind: 'db' }, 'res-1', 3, 4);
    const r = await res.response;
    expect(r.text()).toBe('ab');
    expect(r.usageMetadata).toMatchObject({promptTokenCount: 3, candidatesTokenCount: 4, totalTokenCount: 7});
  });

  it('settles zero counts when usage metadata omits them', async () => {
    fetchSpy.mockResolvedValue(okResponse({ content: [], usage: {} }));
    await inOrg(() => model.generateContent('x'));
    expect(mockSettle).toHaveBeenCalledWith({ kind: 'db' }, 'res-1', 0, 0);
  });

  it('wraps a refused reservation in AiBudgetError with the detail', async () => {
    mockReserve.mockRejectedValue(new Error('cap reached'));
    const err = await inOrg(() => model.generateContent('x')).catch(e => e);
    expect(err).toBeInstanceOf(AiBudgetError);
    expect(err.message).toBe('cap reached');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('stringifies a non-Error reservation failure', async () => {
    mockReserve.mockRejectedValue('plain string');
    const err = await inOrg(() => model.generateContent('x')).catch(e => e);
    expect(err).toBeInstanceOf(AiBudgetError);
    expect(err.message).toBe('plain string');
  });

  it('lets an exempt research call proceed uncapped when its reservation fails', async () => {
    mockReserve.mockRejectedValue(new Error('no budget doc'));
    const res = await billingContext.run({ type: 'research', organizationId: 'orgR' }, () => model.generateContent('x'));
    expect((await res.response).text()).toBe('ab');
    expect(console.error).toHaveBeenCalledWith('[AI] research reservation skipped (exempt type, proceeding uncapped):', 'no budget doc');
    expect(mockSettle).not.toHaveBeenCalled();
  });
});

describe('provider failures', () => {
  it('maps a fetch failure to AiProviderError and settles the input estimate', async () => {
    fetchSpy.mockRejectedValue(new Error('socket hang up'));
    const err = await inOrg(() => model.generateContent('abcdefgh')).catch(e => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.message).toMatch(/^AI provider request failed: /);
    expect(err.message).not.toContain('socket hang up');
    const inputBytes = Buffer.byteLength((fetchSpy.mock.calls[0][1] as { body: string }).body);
    expect(mockSettle).toHaveBeenCalledWith({ kind: 'db' }, 'res-1', Math.ceil(inputBytes / 4), 0);
  });

  it('handles non-object fetch failures', async () => {
    fetchSpy.mockRejectedValue('boom');
    const err = await asResearch(() => model.generateContent('x')).catch(e => e);
    expect(err.message).toMatch(/^AI provider request failed: /);
  });

  it('logs and still throws AiProviderError when settling after a fetch failure also fails', async () => {
    fetchSpy.mockRejectedValue(new Error('down'));
    mockSettle.mockRejectedValue(new Error('settle down'));
    const err = await inOrg(() => model.generateContent('x')).catch(e => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(console.error).toHaveBeenCalledWith('[AI] failed to settle reservation after provider failure:', 'settle down');
  });

  it('logs a non-Error settle failure as-is', async () => {
    fetchSpy.mockRejectedValue(new Error('down'));
    mockSettle.mockRejectedValue('oops');
    await inOrg(() => model.generateContent('x')).catch(() => undefined);
    expect(console.error).toHaveBeenCalledWith('[AI] failed to settle reservation after provider failure:', 'oops');
  });

  it('releases the hold with zero cost on a non-2xx status', async () => {
    fetchSpy.mockResolvedValue(Response.json({}, { status: 503, headers: { 'x-should-retry': 'false' } }));
    const err = await inOrg(() => model.generateContent('x')).catch(e => e);
    expect(err).toBeInstanceOf(AiProviderError);
    expect(err.message).toBe('AI provider returned 503');
    expect(mockSettle).toHaveBeenCalledWith({ kind: 'db' }, 'res-1', 0, 0);
  });

  it('does not settle on a non-2xx status when no reservation exists', async () => {
    fetchSpy.mockResolvedValue(Response.json({}, { status: 500, headers: { 'x-should-retry': 'false' } }));
    await expect(asResearch(() => model.generateContent('x'))).rejects.toThrow('AI provider returned 500');
    expect(mockSettle).not.toHaveBeenCalled();
  });

  it('maps an unreadable body to AiProviderError and settles the estimate', async () => {
    fetchSpy.mockResolvedValue(new Response('bad json', { headers: { 'content-type': 'application/json' } }));
    const err = await inOrg(() => model.generateContent('x')).catch(e => e);
    expect(err.message).toMatch(/^AI provider returned an unreadable body: /);
    expect(mockSettle).toHaveBeenCalledTimes(1);
  });

  it('warns and settles the estimate when usageMetadata is missing on a reserved call', async () => {
    fetchSpy.mockResolvedValue(okResponse({ content: [{ type: 'text', text: 'z' }] }));
    const res = await inOrg(() => model.generateContent('x'));
    expect(console.warn).toHaveBeenCalledWith('[AI] provider returned no usage; settling with the input-size estimate');
    expect(mockSettle).toHaveBeenCalledTimes(1);
    expect((await res.response).usageMetadata).toEqual({ promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 });
  });

  it('does not warn about missing usage on an unreserved call and returns empty text', async () => {
    fetchSpy.mockResolvedValue(okResponse({}));
    const res = await asResearch(() => model.generateContent('x'));
    const r = await res.response;
    expect(console.warn).not.toHaveBeenCalled();
    expect(r.text()).toBe('');
    expect(r.candidates[0].content?.parts).toEqual([{ text: '' }]);
  });
});

describe('startChat', () => {
  const reply = (text: string) => okResponse({ content: [{ type: 'text', text }], usage: { input_tokens: 1, output_tokens: 1 } });

  it('starts with an empty history when no options are given and records both turns', async () => {
    fetchSpy.mockResolvedValue(reply('answer'));
    const chat = model.startChat();
    await asResearch(() => chat.sendMessage('question'));
    expect(body().messages).toEqual([{ role: 'user', content: 'question' }]);
    expect(await chat.getHistory()).toEqual([
      { role: 'user', parts: [{ text: 'question' }] },
      { role: 'model', parts: [{ text: 'answer' }] },
    ]);
  });

  it('prepends seeded history, accepts a content object and forwards the chat options', async () => {
    fetchSpy.mockResolvedValue(reply('ok'));
    const safety = [{ category: 'C', threshold: 'T' }];
    const seed = [{ role: 'user', parts: [{ text: 'earlier' }] }];
    const chat = model.startChat({ history: seed, generationConfig: { temperature: 0.3 }, safetySettings: safety, scrubLevel: 'full' });
    await asResearch(() => chat.sendMessage({ role: 'user', parts: [{ text: 'call 555-123-4567' }] }));
    expect(body().messages).toEqual([{ role: 'user', content: 'earlier\n\ncall [PHONE]' }]);
    expect(body()).not.toHaveProperty('temperature');
    expect(body()).not.toHaveProperty('safetySettings');
    expect(seed).toHaveLength(1);
  });

  it('does not record a turn when the call fails', async () => {
    fetchSpy.mockRejectedValue(new Error('down'));
    const chat = model.startChat();
    await expect(asResearch(() => chat.sendMessage('q'))).rejects.toBeInstanceOf(AiProviderError);
    expect(await chat.getHistory()).toEqual([]);
  });
});
