import { validateEnv } from './env.schema';

const valid = {
  POSTGRES_DB: 'example',
  POSTGRES_USER: 'example',
  POSTGRES_PASSWORD: 'sample-secret',
};

it('uses local defaults and converts port strings to numbers', () => {
  expect(validateEnv(valid)).toMatchObject({
    NODE_ENV: 'development',
    API_PORT: 3000,
    POSTGRES_PORT: 5433,
  });
  expect(validateEnv({ ...valid, API_PORT: '4000' }).API_PORT).toBe(4000);
});

it.each([undefined, '', '   '])(
  'rejects an absent or blank password',
  (password) => {
    expect(() =>
      validateEnv({ ...valid, POSTGRES_PASSWORD: password }),
    ).toThrow('POSTGRES_PASSWORD');
  },
);

it.each(['0', '65536', '1.5', 'invalid'])(
  'rejects port %s without disclosing values',
  (port) => {
    expect(() => validateEnv({ ...valid, POSTGRES_PORT: port })).toThrow(
      /^Missing or invalid configuration: POSTGRES_PORT$/,
    );
  },
);
