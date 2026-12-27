// Loaded only by the test child process, before the CLI starts.
const guid = 'https://himalayas.app/companies/example/jobs/frontend';
const listing = {
  guid,
  companyName: 'Example',
  title: 'Engineer',
  description: 'React',
  applicationLink: 'https://himalayas.app/apply?ref=original',
  locationRestrictions: ['Ukraine'],
  timezoneRestrictions: [],
  pubDate: 1704067200,
  expiryDate: 2051222400,
};
globalThis.fetch = async (input) => {
  const url = new URL(String(input));
  if (
    url.href ===
    'https://himalayas.app/jobs/api/search?q=React&country=UA&page=1&sort=recent'
  )
    return Response.json({ jobs: [listing, listing, null] });
  if (
    url.href ===
    'https://himalayas.app/jobs/api/companies/example/jobs/frontend'
  )
    return Response.json({ job: listing });
  throw new Error('Unexpected request');
};
export {};
