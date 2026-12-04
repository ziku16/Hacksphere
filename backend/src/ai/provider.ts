import { Anthropic } from '@anthropic-ai/sdk';
import type { AreaTag, ModelCallTrace } from '@contracts/types';
import { insertModelCall, getDatabase } from '../db/database';

/**
 * Simple AI provider abstraction.
 * Uses Anthropic Claude model if ANTHROPIC_API_KEY is set.
 * Records each model call in the database for tracing.
 */
export class AIProvider {
  private client: Anthropic;
  private model: string;

  constructor() {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY environment variable is required');
    }
    this.client = new Anthropic({ apiKey });
    this.model = process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-20240620';
  }

  /**
   * Generate a completion for the given area.
   * Returns output string and token usage.
   */
  async generate(area: AreaTag, prompt: string, operationId: string): Promise<{ output: string; usage: { inputTokens: number; outputTokens: number } }> {
    const start = Date.now();
    // Anthropic messages API
    const response = await this.client.completions.create({
      model: this.model,
      max_tokens: 1024,
      temperature: 0,
      prompt,
    });
    const output = response.completion.trim();
    const usage = {
      inputTokens: response.usage?.input_tokens ?? 0,
      outputTokens: response.usage?.output_tokens ?? 0,
    };
    const totalTokens = usage.inputTokens + usage.outputTokens;
    const callNumber = this.getNextCallNumber(operationId);
    const trace: ModelCallTrace = {
      callNumber,
      modelName: this.model,
      areaTag: area,
      input: prompt,
      output,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      totalTokens,
      status: 'success',
      durationMs: Date.now() - start,
      timestamp: new Date().toISOString(),
    };
    insertModelCall(operationId, trace);
    return { output, usage };
  }

  private getNextCallNumber(operationId: string): number {
    const db = getDatabase();
    const row = db.prepare(`SELECT MAX(call_number) as maxCall FROM model_calls WHERE operation_id = ?`).get(operationId) as { maxCall: number | null };
    return (row?.maxCall ?? 0) + 1;
  }
}
