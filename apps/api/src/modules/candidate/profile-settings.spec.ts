import { profileSettingsSchema } from './profile-settings';

const settings = { skills: [], remoteOnly: true };

it.each(['ZZ', '12', 'UK', 'USA', '', 'ſs'])(
  'rejects invalid country "%s"',
  (country) => {
    expect(
      profileSettingsSchema.safeParse({ ...settings, country }).success,
    ).toBe(false);
  },
);

it('normalizes the candidate country before validating its ISO code', () => {
  expect(
    profileSettingsSchema.parse({ ...settings, country: ' ua ' }).country,
  ).toBe('UA');
});
