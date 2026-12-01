/**
 * Bill reading (spec 3 and 6.8): the bill image or PDF is sent to the Claude API,
 * which returns the bill type, provider, period, due date and total. Every value
 * is shown to the owner as "Extracted" and must be confirmed before it is used.
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';

import { isValidISODate } from '../core/dates';
import type { BillFile } from '../state/model';
import { isPdf, readBase64 } from './files';
import { getApiKey } from './settings';

const ExtractedBill = z.object({
  bill_type: z.string().nullable().describe('Kind of utility, e.g. Electricity, Gas, Internet, Water, Phone. Null if unclear.'),
  provider: z.string().nullable().describe('Company that issued the bill. Null if unclear.'),
  period_start: z.string().nullable().describe('First day of the billing/supply period, YYYY-MM-DD. Null if not shown.'),
  period_end: z.string().nullable().describe('Last day of the billing/supply period, YYYY-MM-DD. Null if not shown.'),
  due_date: z.string().nullable().describe('Payment due date, YYYY-MM-DD. Null if not shown.'),
  total_amount: z
    .number()
    .nullable()
    .describe('Total amount due for this bill in AUD, as a number with up to 2 decimals. Null if not shown.'),
});

export type ExtractedValues = {
  type: string | null;
  provider: string | null;
  periodStart: string | null;
  periodEnd: string | null;
  dueDate: string | null;
  totalCents: number | null;
};

const PROMPT = `This is an Australian utility bill. Read these values from it:
- bill type (Electricity, Gas, Internet, Water, Phone, or similar)
- provider name
- billing period start and end dates (the period the charges cover, both days included)
- due date
- total amount due for this bill in AUD

Dates must be YYYY-MM-DD; Australian bills write dates day first (e.g. 17/02/2026 is 2026-02-17).
Use the amount due for this bill's period, not a previous balance on its own. If a value is not on the bill or you are unsure, return null for it rather than guessing.`;

export const BILL_READING_AVAILABLE = true;

export class MissingApiKeyError extends Error {
  constructor() {
    super('Add your Anthropic API key in Settings to read bills automatically.');
  }
}

export async function extractBill(file: BillFile): Promise<ExtractedValues> {
  const apiKey = await getApiKey();
  if (!apiKey) throw new MissingApiKeyError();
  const client = new Anthropic({ apiKey });
  const data = await readBase64(file.uri);

  const source: Anthropic.Beta.BetaContentBlockParam = isPdf(file)
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
    : {
        type: 'image',
        source: {
          type: 'base64',
          media_type: (file.mimeType === 'image/png' ? 'image/png' : file.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg'),
          data,
        },
      };

  const response = await client.beta.messages.parse({
    model: 'claude-opus-5-5',
    max_tokens: 16000,
    // If the request is declined, the API retries it on a fallback model.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'low', format: betaZodOutputFormat(ExtractedBill) },
    messages: [{ role: 'user', content: [source, { type: 'text', text: PROMPT }] }],
  });

  if (response.stop_reason === 'refusal') throw new Error('The bill could not be read. Please enter the values yourself.');
  const out = response.parsed_output;
  if (!out) throw new Error('The bill could not be read. Please enter the values yourself.');

  const date = (s: string | null) => (s && isValidISODate(s) ? s : null);
  const amount = out.total_amount != null && out.total_amount >= 0 ? Math.round(out.total_amount * 100) : null;
  return {
    type: out.bill_type?.trim() || null,
    provider: out.provider?.trim() || null,
    periodStart: date(out.period_start),
    periodEnd: date(out.period_end),
    dueDate: date(out.due_date),
    totalCents: amount,
  };
}

export function describeExtractError(e: unknown): string {
  if (e instanceof MissingApiKeyError) return e.message;
  if (e instanceof Anthropic.AuthenticationError) return 'The Anthropic API key was not accepted. Check it in Settings.';
  if (e instanceof Anthropic.RateLimitError) return 'Too many requests right now. Try again in a minute.';
  if (e instanceof Anthropic.APIConnectionError) return 'No connection to the bill reading service. Check your internet.';
  if (e instanceof Anthropic.APIError) return `The bill reading service returned an error (${e.status}).`;
  return e instanceof Error ? e.message : 'The bill could not be read.';
}
