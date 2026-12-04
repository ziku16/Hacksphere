import { readFileSync } from 'fs';
import { join } from 'path';
import type { RawMessage } from '../contracts';

/**
 * Simple UUID v4 generator
 */
function uuidv4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

/**
 * Parse messages from a text file.
 * Format: Each message separated by blank line, with fields: From, Date, Message
 */
export function parseMessageFile(filePath: string): RawMessage[] {
  const content = readFileSync(filePath, 'utf-8');
  const messages: RawMessage[] = [];

  // Split by blank lines (double newline)
  const blocks = content.split(/\n\s*\n/).filter(b => b.trim().length > 0);

  for (const block of blocks) {
    const lines = block.trim().split('\n');
    if (lines.length < 3) continue;

    // Parse From, Date, Message
    const fromLine = lines[0].trim();
    const dateLine = lines[1].trim();
    const messageLines = lines.slice(2);

    const sourceMatch = fromLine.match(/^From:\s*(.+)$/i);
    const dateMatch = dateLine.match(/^Date:\s*(.+)$/i);

    if (!sourceMatch || !dateMatch) continue;

    const source = sourceMatch[1].trim();
    const date = dateMatch[1].trim();
    const content = messageLines.join('\n').trim();

    // Detect language
    const language = detectLanguage(content);

    messages.push({
      id: uuidv4(),
      source,
      date,
      content,
      language,
      receivedAt: new Date().toISOString(),
    });
  }

  return messages;
}

function detectLanguage(text: string): 'english' | 'roman_urdu' | 'mixed' {
  // Simple heuristic: check for common Roman Urdu words
  const romanUrduWords = ['hai', 'ka', 'ke', 'ki', 'se', 'mein', 'aur', 'ya', 'nahin', 'nahi', 'kya', 'kab', 'kaise', 'kitna', 'rate', 'rupees', 'rs', 'bhai', 'salam', 'kal', 'aaj', 'par', 'ko', 'lekin', 'magar', 'to', 'ab', 'naya', 'purana', 'khatam', 'ho', 'gaya', 'tha', 'thi', 'the', 'bhi', 'sirf', 'bas', 'itna', 'utna', 'gaon', 'camp', 'families', 'aayi', 'aaye', 'chuki', 'chuka', 'ginti', 'ki', 'sarkari', 'list', 'dilli', 'bridge', 'sarak', 'band', 'pani', 'bohat', 'trucks', 'pickup', 'van', 'generator', 'cold', 'box', 'vaccines', 'insulin', 'must', 'stay', 'power', 'whole', 'trip', 'dr', 'sana', 'camps', 'until', 'pm', 'each', 'day', 'volunteers', 'confirmed', 'nobody', 'works', 'more', 'than', 'hours', 'am', 'shifts', 'needs', 'at', 'least', 'per', 'shift', 'filming', 'inside', 'school', 'camp', 'tomorrow', 'story', 'can', 'we', 'film', 'for', 'a'];

  const words = text.toLowerCase().split(/\s+/);
  let urduCount = 0;
  let englishCount = 0;

  for (const word of words) {
    if (romanUrduWords.includes(word)) {
      urduCount++;
    } else if (/^[a-z]+$/.test(word)) {
      englishCount++;
    }
  }

  if (urduCount > englishCount && urduCount > 2) return 'roman_urdu';
  if (urduCount > 0 && englishCount > 0) return 'mixed';
  return 'english';
}

/**
 * Generate a sample message file for testing
 */
export function generateSampleMessageFile(outputPath: string): void {
  const sample = `From: District Relief Office, email
Date: 14 Nov
Message: Three camps are open: Govt Girls School holds 250 people, Community Hall holds 200, and the BHU grounds hold 150. Each camp must keep a separate section for women and children, who are about 70% of those displaced. Official count so far: 96 families, about 5 people per family.

From: NGO Director, email
Date: 14 Nov
Message: The operation runs 5 days, 20 to 24 Nov. A family ration is 3 kg per day. Where two family counts disagree, plan on the higher one. Money must not move between donor funds.

From: Noor Welfare Trust, email
Date: 15 Nov
Message: We commit Rs 900,000 for food only. Rs 500,000 will be released on 20 Nov and Rs 400,000 on 24 Nov.

From: Finance, email
Date: 15 Nov
Message: Medical fund Rs 300,000, medical use only. Shelter and transport fund Rs 450,000, for those two only. Bedding kit Rs 2,500 per family. Medicine pack Rs 350 per person.

From: Ration supplier, WhatsApp
Date: 10 Nov
Message: Ration pack Rs 220 per kg.

From: Ration supplier, WhatsApp
Date: 16 Nov
Message: Salam! Ration ka naya rate Rs 260 per kg hai. Delivery free hai. Purana rate khatam.

From: Transport coordinator, email
Date: 15 Nov
Message: Fleet: two trucks carrying 1,000 kg each at Rs 18,000 per trip; one 4x4 pickup carrying 600 kg at Rs 8,000 per trip; one van with generator and cold box carrying 300 kg at Rs 10,000 per trip.

From: Driver, WhatsApp
Date: 16 Nov
Message: Bhai, Dhok Bridge ke baad wali sarak band hai, pani bohat hai. BHU grounds sirf pickup se pohanch sakte hain. Trucks bridge ke is paar tak hi jayenge.

From: Medical volunteer, WhatsApp
Date: 16 Nov
Message: Dr Sana can be at the camps only until 6 pm each day. Vaccines and insulin must stay in a cold box with power for the whole trip.

From: Volunteer coordinator, email
Date: 16 Nov
Message: 24 volunteers confirmed. Nobody works more than 8 hours a day. Camps run 8 am to 8 pm in two 6-hour shifts, and each camp needs at least 4 volunteers per shift.

From: Village contact, WhatsApp
Date: 17 Nov
Message: Dhok gaon se 112 families camps mein aa chuki hain. Sarkari list mein 96 hain, lekin maine khud ginti ki hai.

From: TV news crew, WhatsApp
Date: 17 Nov
Message: Can we film inside the School camp tomorrow for a story?
`;
  const fs = require('fs');
  fs.writeFileSync(outputPath, sample);
}