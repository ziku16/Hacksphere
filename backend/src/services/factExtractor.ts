import type { RawMessage, ExtractedFact, AreaTag } from '../contracts';
import { AIProvider } from '../ai/provider';

const FACT_EXTRACTION_PROMPT = `You are an AI assistant extracting structured facts from flood relief messages in English and Roman Urdu.

Extract facts from the message below. Each fact must have:
- type: one of [camp_info, family_count, ration_info, supplier_price, transport_info, road_status, medical_info, budget_info, volunteer_info, operation_dates, constraint, irrelevant]
- confidence: 0.0 to 1.0
- data: structured key-value pairs
- rawText: the exact text segment this fact comes from

Source: {source}
Date: {date}
Message:
---
{message}
---

Return a JSON array of facts. If no facts, return empty array.
Only include facts directly stated in the message.
For Roman Urdu text, translate key terms to English in data.

Examples:
- "Three camps are open: Govt Girls School holds 250 people" -> camp_info with data: {name: "Govt Girls School", capacity: 250}
- "Ration ka naya rate Rs 260 per kg hai" -> supplier_price with data: {pricePerKg: 260, currency: "PKR"}
- "Dhok Bridge ke baad wali sarak band hai" -> road_status with data: {location: "Dhok Bridge", status: "closed", reason: "flooding"}
- "Dr Sana can be at the camps only until 6 pm" -> medical_info with data: {doctor: "Dr Sana", availableUntil: "18:00"}
- "Can we film inside the School camp tomorrow" -> irrelevant with data: {reason: "media request not operational"}`;

export class FactExtractor {
  private ai: AIProvider;

  constructor() {
    this.ai = new AIProvider();
  }

  async extractFacts(message: RawMessage, operationId: string): Promise<ExtractedFact[]> {
    const prompt = FACT_EXTRACTION_PROMPT
      .replace('{source}', message.source)
      .replace('{date}', message.date)
      .replace('{message}', message.content);
    const { output } = await this.ai.generate('reading', prompt, operationId);

    try {
      const parsed = JSON.parse(output);
      if (!Array.isArray(parsed)) return [];

      return parsed.map((fact: any, index: number) => ({
        id: `${message.id}-fact-${index}`,
        messageId: message.id,
        type: fact.type,
        source: message.source,
        date: message.date,
        confidence: fact.confidence ?? 0.8,
        data: fact.data ?? {},
        rawText: fact.rawText ?? '',
        isStale: false,
        isConflicting: false,
      }));
    } catch (e) {
      console.error('Failed to parse fact extraction output:', output);
      return [];
    }
  }
}
