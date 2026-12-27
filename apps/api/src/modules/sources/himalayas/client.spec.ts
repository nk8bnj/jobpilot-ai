import { checkHimalayasJob, searchHimalayas } from './client';

const query = { q: 'C++ & DevOps', country: 'UA', page: 2 };
it('fetches exactly one search page with only public filters', async () => {
  const request = jest.fn().mockResolvedValue(Response.json({ jobs: [null] }));
  const input = { ...query, resume: 'private' };
  const result = await searchHimalayas(input, request);
  expect(request).toHaveBeenCalledTimes(1);
  const [url, options] = request.mock.calls[0];
  expect(String(url)).toBe(
    'https://himalayas.app/jobs/api/search?q=C%2B%2B+%26+DevOps&country=UA&page=2&sort=recent',
  );
  expect(options).toEqual({
    signal: expect.any(AbortSignal),
    redirect: 'error',
  });
  expect(result.rejected).toEqual([{ index: 0, fields: ['record'] }]);
});
it.each([429, 503])(
  'reports HTTP %i without retrying or exposing the response body',
  async (status) => {
    const request = jest
      .fn()
      .mockResolvedValue(
        new Response('sensitive', { status, headers: { 'Retry-After': '60' } }),
      );
    await expect(searchHimalayas(query, request)).rejects.toMatchObject({
      status,
      retryAfter: '60',
      message: 'Himalayas HTTP ' + status,
    });
    expect(request).toHaveBeenCalledTimes(1);
  },
);
it('fails before sending an invalid page or country', async () => {
  const request = jest.fn();
  for (const invalid of [{ page: 0 }, { page: 1.5 }, { country: 'ZZ' }]) {
    await expect(
      searchHimalayas({ ...query, ...invalid }, request),
    ).rejects.toThrow();
  }
  expect(request).not.toHaveBeenCalled();
});
it('does not expose invalid JSON or treat a timeout as an empty page', async () => {
  const invalid = jest.fn().mockResolvedValue(new Response('private content'));
  await expect(searchHimalayas(query, invalid)).rejects.toThrow(
    'Invalid Himalayas JSON',
  );
  const timeout = new DOMException('Timed out', 'TimeoutError');
  await expect(
    searchHimalayas(query, jest.fn().mockRejectedValue(timeout)),
  ).rejects.toBe(timeout);
});

it('accepts exactly 5 MiB and cancels an oversized stream without Content-Length', async () => {
  const limit = 5 * 1024 * 1024;
  const json = '{"jobs":[],"note":"я"}';
  const bytes = new TextEncoder().encode(json);
  const padding = new Uint8Array(limit - bytes.length).fill(32);
  const exact = new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(bytes.slice(0, -3));
        controller.enqueue(bytes.slice(-3));
        controller.enqueue(padding);
        controller.close();
      },
    }),
  );
  await expect(
    searchHimalayas(query, jest.fn().mockResolvedValue(exact)),
  ).resolves.toEqual({ jobs: [], rejected: [] });
  const cancel = jest.fn();
  const oversized = new Response(
    new ReadableStream(
      {
        start(controller) {
          controller.enqueue(bytes);
          controller.enqueue(padding);
          controller.enqueue(new Uint8Array([32]));
        },
        pull(controller) {
          controller.close();
        },
        cancel,
      },
      { highWaterMark: 0 },
    ),
  );
  await expect(
    searchHimalayas(query, jest.fn().mockResolvedValue(oversized)),
  ).rejects.toThrow('Himalayas response exceeds 5 MiB');
  expect(cancel).toHaveBeenCalledTimes(1);
});

const savedVersion = new Date(1704067200000);
const guid = 'https://himalayas.app/companies/example/jobs/engineer';
it('checks a listing only on the fixed API origin and distinguishes closed from unavailable', async () => {
  const request = jest
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        job: { guid, pubDate: 1704067200, expiryDate: 2051222400 },
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 410 }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockRejectedValueOnce(new Error('network'));
  expect(
    await checkHimalayasJob(
      'https://example.org/companies/example/jobs/engineer',
      savedVersion,
      request,
    ),
  ).toEqual({ status: 'unavailable' });
  expect(request).not.toHaveBeenCalled();
  for (const expected of ['open', 'closed', 'unavailable', 'unavailable']) {
    expect(await checkHimalayasJob(guid, savedVersion, request)).toMatchObject({
      status: expected,
    });
  }
  expect(String(request.mock.calls[0][0])).toBe(
    'https://himalayas.app/jobs/api/companies/example/jobs/engineer',
  );
  request.mockResolvedValueOnce(
    new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
  );
  await expect(
    checkHimalayasJob(guid, savedVersion, request),
  ).rejects.toMatchObject({
    status: 429,
    retryAfter: '120',
  });
});

it.each([undefined, 1704067199, 1704067200000])(
  'ignores unverifiable status versions (%p)',
  async (pubDate) => {
    const request = jest
      .fn()
      .mockResolvedValue(
        Response.json({ job: { guid, pubDate, expiryDate: 1704067201 } }),
      );
    expect(await checkHimalayasJob(guid, savedVersion, request)).toEqual({
      status: 'unavailable',
    });
  },
);
