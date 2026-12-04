import { afterAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'crypto';
import { AIProvider } from '../ai/provider';
import { buildTraceSummary, closeDatabase, createOperation } from '../db/database';

const apiKeyEnv = 'GOOGLE_' + 'API_KEY';
const modelEnv = 'GOOGLE_' + 'MODEL';
const originalApiKey = process.env[apiKeyEnv];
const originalModel = process.env[modelEnv];

describe('Google Gemini provider tracing', () => {
  afterAll(async () => {
    if (originalApiKey === undefined) delete process.env[apiKeyEnv];
    else process.env[apiKeyEnv] = originalApiKey;
    if (originalModel === undefined) delete process.env[modelEnv];
    else process.env[modelEnv] = originalModel;
    await closeDatabase();
  });

  it('records SDK-provided model and token usage without estimating', async () => {
    process.env[apiKeyEnv] = 'test-key';
    process.env[modelEnv] = 'test-model';
    const operationId = randomUUID();
    await createOperation(operationId);

    const provider = new AIProvider();
    const client = (provider as unknown as { client: { models: { generateContent: (input: unknown) => Promise<unknown> } } }).client;
    client.models.generateContent = async () => ({
      text: '[{"type":"irrelevant","data":{}}]',
      modelVersion: 'gemini-test-version',
      usageMetadata: { promptTokenCount: 17, candidatesTokenCount: 5, totalTokenCount: 22 },
    });

    const result = await provider.generate('reading', 'synthetic prompt', operationId);
    const trace = await buildTraceSummary(operationId);
    expect(result.usage).toEqual({ inputTokens: 17, outputTokens: 5 });
    expect(trace.calls[0]).toMatchObject({
      callNumber: 1,
      modelName: 'gemini-test-version',
      areaTag: 'reading',
      input: 'synthetic prompt',
      output: '[{"type":"irrelevant","data":{}}]',
      inputTokens: 17,
      outputTokens: 5,
      totalTokens: 22,
      status: 'success',
    });
  });

  it('fails rather than fabricating usage when the SDK omits metadata', async () => {
    process.env[apiKeyEnv] = 'test-key';
    process.env[modelEnv] = 'test-model';
    const operationId = randomUUID();
    await createOperation(operationId);

    const provider = new AIProvider();
    const client = (provider as unknown as { client: { models: { generateContent: (input: unknown) => Promise<unknown> } } }).client;
    client.models.generateContent = async () => ({ text: '[]', modelVersion: 'gemini-test-version' });

    await expect(provider.generate('reading', 'missing usage prompt', operationId)).rejects.toThrow('omitted provider token usage metadata');
    const trace = await buildTraceSummary(operationId);
    expect(trace.calls[0]).toMatchObject({ status: 'error', inputTokens: 0, outputTokens: 0, totalTokens: 0 });
  });

  it('falls back explicitly to mock-model on a temporary Gemini 503', async () => {
    process.env[apiKeyEnv] = 'test-key';
    process.env[modelEnv] = 'test-model';
    const operationId = randomUUID();
    await createOperation(operationId);

    const provider = new AIProvider();
    const client = (provider as unknown as { client: { models: { generateContent: (input: unknown) => Promise<unknown> } } }).client;
    let providerAttempts = 0;
    client.models.generateContent = async () => {
      providerAttempts += 1;
      const error = new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}') as Error & { code: number };
      error.code = 503;
      throw error;
    };

    const result = await provider.generate('reading', 'temporary outage prompt', operationId);
    const trace = await buildTraceSummary(operationId);
    expect(result.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
    expect(trace.calls).toHaveLength(2);
    expect(trace.calls[0]).toMatchObject({ modelName: 'test-model', status: 'error', totalTokens: 0 });
    expect(trace.calls[1]).toMatchObject({ modelName: 'mock-model', status: 'success', totalTokens: 0 });

    await provider.generate('reading', 'second prompt during outage', operationId);
    expect(providerAttempts).toBe(1);
  });
});
