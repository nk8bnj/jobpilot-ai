import { utcOffset } from '../../utc-offset';
import { z } from 'zod';
import { countryCodes } from '../../country-code';

// English source labels that differ from Node's Intl.DisplayNames.
const byName = new Map<string, string>([
  ['Antigua and Barbuda', 'AG'],
  ['Bonaire, Sint Eustatius and Saba', 'BQ'],
  ['Bosnia and Herzegovina', 'BA'],
  ['Brunei Darussalam', 'BN'],
  ['Cabo Verde', 'CV'],
  ['Congo', 'CG'],
  ['Congo, The Democratic Republic of the', 'CD'],
  ["Côte d'Ivoire", 'CI'],
  ['Falkland Islands (Malvinas)', 'FK'],
  ['Heard Island and McDonald Islands', 'HM'],
  ['Holy See (Vatican City State)', 'VA'],
  ['Hong Kong', 'HK'],
  ["Lao People's Democratic Republic", 'LA'],
  ['Macao', 'MO'],
  ['Micronesia, Federated States of', 'FM'],
  ['Myanmar', 'MM'],
  ['Palestine, State of', 'PS'],
  ['Pitcairn', 'PN'],
  ['Russian Federation', 'RU'],
  ['Saint Barthélemy', 'BL'],
  ['Saint Helena, Ascension and Tristan da Cunha', 'SH'],
  ['Saint Kitts and Nevis', 'KN'],
  ['Saint Lucia', 'LC'],
  ['Saint Martin (French part)', 'MF'],
  ['Saint Pierre and Miquelon', 'PM'],
  ['Saint Vincent and the Grenadines', 'VC'],
  ['Sao Tome and Principe', 'ST'],
  ['Sint Maarten (Dutch part)', 'SX'],
  ['Svalbard and Jan Mayen', 'SJ'],
  ['Syrian Arab Republic', 'SY'],
  ['Trinidad and Tobago', 'TT'],
  ['Turkey', 'TR'],
  ['Turks and Caicos Islands', 'TC'],
  ['United States Minor Outlying Islands', 'UM'],
  ['Virgin Islands, British', 'VG'],
  ['Virgin Islands, U.S.', 'VI'],
  ['Wallis and Futuna', 'WF'],
]);
const names = new Intl.DisplayNames('en', { type: 'region' });
for (const code of countryCodes) {
  byName.set(code, code);
  byName.set(names.of(code)!, code);
}

export const locations = z
  .array(z.string().trim())
  .optional()
  .transform((labels, ctx) => {
    if (!labels) return { locationScope: 'UNKNOWN' as const, countries: [] };
    if (!labels.length)
      return { locationScope: 'WORLDWIDE' as const, countries: [] };
    const countries = new Set<string>();
    for (const label of labels) {
      // Kosovo has no code in the project's ISO list. Keep other eligible countries.
      if (label === 'Kosovo') continue;
      const code = byName.get(label);
      if (!code) {
        ctx.addIssue({ code: 'custom', message: 'Unknown country' });
        return z.NEVER;
      }
      countries.add(code);
    }
    if (!countries.size) {
      ctx.addIssue({ code: 'custom', message: 'No supported countries' });
      return z.NEVER;
    }
    return { locationScope: 'RESTRICTED' as const, countries: [...countries] };
  });

// Himalayas represents unrestricted hours as [] or this full set.
const allOffsets = new Set([
  -11, -10, -9.5, -9, -8, -7, -6, -5, -4, -3.5, -3, -2, -1, 0, 1, 2, 3, 3.5, 4,
  4.5, 5, 5.5, 5.75, 6, 6.5, 7, 8, 8.75, 9, 9.5, 10, 10.5, 11, 12, 12.75, 13,
  14,
]);
export const offsets = z.array(utcOffset).transform((values) => {
  const unique = new Set(values);
  return unique.size === allOffsets.size &&
    values.every((value) => allOffsets.has(value))
    ? []
    : [...unique];
});
