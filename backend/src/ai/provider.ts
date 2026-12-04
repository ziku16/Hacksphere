import { GoogleGenAI } from '@google/genai';
import type { AreaTag, ModelCallTrace } from '../contracts';
import { getNextModelCallNumber, insertModelCall } from '../db/database';
import { MockAIProvider } from './mockProvider';

/**
 * Google Gemini provider.
 *
 * The mock provider is intentionally explicit in traces (`mock-model`) and is
 * only selected when GOOGLE_API_KEY is absent or still a placeholder.
 */
export class AIProvider {
  private readonly apiKey: string | null;
  private readonly model: string;
  private readonly useMock: boolean;
  private readonly mockProvider: MockAIProvider;
  private readonly client: GoogleGenAI | null;

  constructor() {
    const apiKey = process.env.GOOGLE_API_KEY?.trim();
    this.apiKey = apiKey && apiKey !== 'your_api_key_here' ? apiKey : null;
    this.model = process.env.GOOGLE_MODEL || 'gemini-3.8-flash';
    this.useMock = !this.apiKey;
    this.mockProvider = new MockAIProvider();
    this.client = this.apiKey ? new GoogleGenAI({
      apiKey: this.apiKey,
      httpOptions: {
        timeout: 30_000,
        retryOptions: { attempts: 1 },
      },
    }) : null;
    if (this.useMock) console.warn('GOOGLE_API_KEY not set, using the explicit mock-model provider for testing');
  }

  async generate(area: AreaTag, prompt: string, operationId: string): Promise<{ output: string; usage: { inputTokens: number; outputTokens: number } }> {
    if (this.useMock) return this.mockProvider.generate(area, prompt, operationId);

    const start = Date.now();
    try {
      const response = await this.client!.models.generateContent({
        model: this.model,
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        config: {
          temperature: 0,
          responseMimeType: 'application/json',
        },
      });

      const usage = response.usageMetadata;
      if (!usage || usage.promptTokenCount == null || usage.candidatesTokenCount == null || usage.totalTokenCount == null) {
        throw new Error('Gemini response omitted provider token usage metadata');
      }

      const output = response.text;
      if (!output) throw new Error('Gemini response contained no text output');

      const inputTokens = usage.promptTokenCount;
      const outputTokens = usage.candidatesTokenCount;
      const totalTokens = usage.totalTokenCount;
      await this.recordTrace(operationId, {
        callNumber: await getNextModelCallNumber(operationId),
        modelName: response.modelVersion || this.model,
        areaTag: area,
        input: prompt,
        output,
        inputTokens,
        outputTokens,
        totalTokens,
        status: 'success',
        durationMs: Date.now() - start,
        timestamp: new Date().toISOString(),
      });
      return { output, usage: { inputTokens, outputTokens } };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown Gemini error';
      await this.recordTrace(operationId, {
        callNumber: await getNextModelCallNumber(operationId),
        modelName: this.model,
        areaTag: area,
        input: prompt,
        output: '',
        inputTokens: 0,
        outputTokens: 0,
        totalTokens: 0,
        status: 'error',
        durationMs: Date.now() - start,
        timestamp: new Date().toISOString(),
        errorMessage,
      });
      throw error;
    }
  }

  private async recordTrace(operationId: string, trace: ModelCallTrace): Promise<void> {
    await insertModelCall(operationId, trace);
  }

}
