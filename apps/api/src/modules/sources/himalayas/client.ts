import { z } from 'zod';
import { countryCode } from '../../country-code';
import { readHimalayasPage } from './mapper';

export class HimalayasHttpError extends Error {
  constructor(
    readonly status: number,
    readonly retryAfter: string | null,
  ) {
    super('Himalayas HTTP ' + status);
  }
}

const search = z.object({
  q: z.string().trim().min(1),
  country: countryCode,
  page: z.int().positive(),
});

const maxResponseBytes = 5 * 1024 * 1024;

async function readPageText(response: Response) {
  if (!response.body) return '';
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = '';
  // Exiting the async iterator early cancels the response stream.
  for await (const chunk of response.body) {
    bytes += chunk.byteLength;
    if (bytes > maxResponseBytes)
      throw new Error('Himalayas response exceeds 5 MiB');
    text += decoder.decode(chunk, { stream: true });
  }
  return text + decoder.decode();
}

export async function searchHimalayas(
  input: z.input<typeof search>,
  request: typeof fetch = fetch,
) {
  const { q, country, page } = search.parse(input);
  const url = new URL('https://himalayas.app/jobs/api/search');
  url.search = new URLSearchParams({
    q,
    country,
    page: String(page),
    sort: 'recent',
  }).toString();
  const response = await request(url, {
    signal: AbortSignal.timeout(10000),
    redirect: 'error',
  });
  if (!response.ok) {
    await response.body?.cancel();
    throw new HimalayasHttpError(
      response.status,
      response.headers.get('Retry-After'),
    );
  }
  const text = await readPageText(response);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw new Error('Invalid Himalayas JSON');
  }
  return readHimalayasPage(body);
}
