/**
 * Bill reading (spec 3 and 6.8): the bill image or PDF is sent to the Claude API,
 * which returns the bill type, provider, period, due date and total. Every value
 * is shown to the owner as "Extracted" and must be confirmed before it is used.
 *
 * This calls the Messages API over plain HTTPS. The official TypeScript SDK fails
 * to load under React Native's bundler (a circular import inside the SDK crashes
 * the app at startup in Expo Go), so it is not used here.
 */
import { isValidISODate } from '../core/dates';
import type { BillFile } from '../state/model';
import { isPdf, readBase64 } from './files';
import { getApiKey } from './settings';

const API_URL = 'https://api.anthropic.com/v1/messages';
const MODEL = 'claude-opus-5-5';

const nullable = (type: 'string' | 'number', description: string) => ({ type: [type, 'null'], description });

/** JSON schema for structured output: the API guarantees the reply matches it. */
const BILL_SCHEMA = {
  type: 'object',
  properties: {
    bill_type: nullable('string', 'Kind of utility, e.g. Electricity, Gas, Internet, Water, Phone. Null if unclear.'),
    provider: nullable('string', 'Company that issued the bill. Null if unclear.'),
    period_start: nullable('string', 'First day of the billing/supply period, YYYY-MM-DD. Null if not shown.'),
    period_end: nullable('string', 'Last day of the billing/supply period, YYYY-MM-DD. Null if not shown.'),
    due_date: nullable('string', 'Payment due date, YYYY-MM-DD. Null if not shown.'),
    total_amount: nullable('number', 'Total amount due for this bill in AUD, up to 2 decimals. Null if not shown.'),
  },
  required: ['bill_type', 'provider', 'period_start', 'period_end', 'due_date', 'total_amount'],
  additionalProperties: false,
} as const;

interface RawBill {
  bill_type: string | null;
  provider: string | null;
  period_start: string | null;
  period_end: string | null;
  due_date: string | null;
  total_amount: number | null;
}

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

export class BillReadingError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

function mediaTypeOf(file: BillFile): string {
  if (file.mimeType === 'image/png' || file.mimeType === 'image/webp' || file.mimeType === 'image/gif') return file.mimeType;
  return 'image/jpeg';
}

export async function extractBill(file: BillFile): Promise<ExtractedValues> {
  const apiKey = await getApiKey();
  if (!apiKey) throw new MissingApiKeyError();
  const data = await readBase64(file.uri);

  const source = isPdf(file)
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }
    : { type: 'image', source: { type: 'base64', media_type: mediaTypeOf(file), data } };

  let res: Response;
  try {
    res = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        // If the request is declined, the API retries it on a fallback model.
        'anthropic-beta': 'server-side-fallback-2026-07-01',
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 16000,
        fallbacks: 'default',
        output_config: { effort: 'low', format: { type: 'json_schema', schema: BILL_SCHEMA } },
        messages: [{ role: 'user', content: [source, { type: 'text', text: PROMPT }] }],
      }),
    });
  } catch {
    throw new BillReadingError('No connection to the bill reading service. Check your internet.');
  }

  if (!res.ok) throw new BillReadingError(`The bill reading service returned an error (${res.status}).`, res.status);

  const body = (await res.json()) as { stop_reason?: string; content?: { type: string; text?: string }[] };
  if (body.stop_reason === 'refusal') throw new BillReadingError('The bill could not be read. Please enter the values yourself.');
  const text = body.content?.find((b) => b.type === 'text')?.text;
  let out: RawBill;
  try {
    out = JSON.parse(text ?? '') as RawBill;
  } catch {
    throw new BillReadingError('The bill could not be read. Please enter the values yourself.');
  }

  const date = (s: string | null) => (s && isValidISODate(s) ? s : null);
  const amount =
    typeof out.total_amount === 'number' && Number.isFinite(out.total_amount) && out.total_amount >= 0
      ? Math.round(out.total_amount * 100)
      : null;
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
  if (e instanceof BillReadingError) {
    if (e.status === 401 || e.status === 403) return 'The Anthropic API key was not accepted. Check it in Settings.';
    if (e.status === 429) return 'Too many requests right now. Try again in a minute.';
    if (e.status === 529 || (e.status != null && e.status >= 500)) return 'The bill reading service is busy. Try again in a minute.';
  }
  return e instanceof Error ? e.message : 'The bill could not be read.';
}
