import { parseAnalysis } from './analysis';

const answer = { score: 0, matches: [], gaps: [], unknowns: [] };

it('distinguishes a valid zero from malformed JSON', () => {
  expect(parseAnalysis(JSON.stringify(answer))).toEqual({
    error: null,
    data: answer,
  });
  expect(parseAnalysis('{"score":')).toEqual({ error: 'INVALID_JSON' });
});

it.each([
  { score: -1 },
  { score: 101 },
  { score: '90' },
  { matches: [' '] },
  { unknowns: null },
  { recipient: 'other' },
  { gaps: undefined },
])('rejects invalid output %j', (patch) => {
  expect(parseAnalysis(JSON.stringify({ ...answer, ...patch }))).toEqual({
    error: 'INVALID_RESPONSE',
  });
});
