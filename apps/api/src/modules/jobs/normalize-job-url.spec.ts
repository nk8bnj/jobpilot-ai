import { normalizeJobUrl } from './normalize-job-url';

it('removes tracking and anchors while keeping the job ID and sorting keys', () => {
  expect(
    normalizeJobUrl(
      'https://EXAMPLE.org:443/jobs?z=1&UTM_source=a&fbclid=b&id=42&gclid=c#details',
    ),
  ).toBe('https://example.org/jobs?id=42&z=1');
});

it('preserves hash routes and distinct job IDs', () => {
  expect(normalizeJobUrl('https://example.org/#/jobs/42')).toBe(
    'https://example.org/#/jobs/42',
  );
  expect(normalizeJobUrl('https://example.org/?id=1')).not.toBe(
    normalizeJobUrl('https://example.org/?id=2'),
  );
});
