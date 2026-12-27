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
  return readHimalayasPage(await fetchJson(url, request));
}

async function fetchJson(url: URL, request: typeof fetch) {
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
  return body;
}

const unixSeconds = z.int().positive().max(253402300799);
const statusSchema = z.object({
  job: z.object({
    guid: z.string(),
    pubDate: unixSeconds,
    expiryDate: unixSeconds,
  }),
});

type ListingStatus =
  { status: 'open' | 'unavailable' } | { status: 'closed'; version: Date };

export async function checkHimalayasJob(
  guid: string,
  savedVersion: Date,
  request: typeof fetch = fetch,
): Promise<ListingStatus> {
  const path =
    /^https:\/\/himalayas\.app(\/companies\/[a-zA-Z0-9_-]+\/jobs\/[a-zA-Z0-9_-]+)\/?$/.exec(
      guid,
    )?.[1];
  if (!path) return { status: 'unavailable' };
  try {
    const data = await fetchJson(
      new URL('https://himalayas.app/jobs/api' + path),
      request,
    );
    return interpretStatus(data, guid, savedVersion);
  } catch (error) {
    if (error instanceof HimalayasHttpError) {
      if (error.status === 429) throw error;
      if (error.status === 410)
        return { status: 'closed', version: savedVersion };
    }
    return { status: 'unavailable' };
  }
}

function interpretStatus(
  data: unknown,
  guid: string,
  savedVersion: Date,
): ListingStatus {
  const { job } = statusSchema.parse(data);
  const version = new Date(job.pubDate * 1000);
  if (job.guid !== guid || version < savedVersion)
    return { status: 'unavailable' };
  return job.expiryDate * 1000 > Date.now()
    ? { status: 'open' }
    : { status: 'closed', version };
}
