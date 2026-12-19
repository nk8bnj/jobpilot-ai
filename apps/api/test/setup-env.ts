Object.assign(process.env, {
  NODE_ENV: 'test',
  API_PORT: '3001',
  POSTGRES_DB: 'jobpilot_test',
  POSTGRES_USER: 'test_user',
  POSTGRES_PASSWORD: 'test_only',
  POSTGRES_PORT: '5434',
});
