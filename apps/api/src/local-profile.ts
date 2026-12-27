import { readFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ZodError } from 'zod';
import { AppModule } from './app.module';
import { CandidateService } from './modules/candidate/candidate.service';
import { demoOwnerId } from './modules/candidate/demo-owner';

const hints = new Map([
  ['commercialExperienceMonths', 'expected a non-negative integer'],
  ['minMonthlySalaryUsd', 'expected a positive integer'],
  ['country', 'expected a two-letter ISO country code'],
  ['standardUtcOffset', 'expected a number between -12 and 14'],
  [
    'directions',
    'select a supported direction with priority HIGH, MEDIUM or LOW',
  ],
  ['coreStack', 'expected frontend or backend technology lists'],
  ['maxEnglishLevel', 'expected A1, A2, B1, B2, C1 or C2'],
  ['employmentTypes', 'expected a list of supported employment types'],
  ['remoteOnly', 'expected true or false'],
  ['requireSalary', 'expected true or false'],
  ['currentSkills', 'expected at least one non-empty technology name'],
]);

function explainSettings(error: ZodError) {
  return error.issues
    .map((issue) => {
      const field = issue.path.join('.') || 'settings';
      // Default Zod messages for unknown keys can include user input.
      if (issue.code === 'unrecognized_keys')
        return '- ' + field + ': unsupported field';
      if (issue.code === 'custom') return '- ' + field + ': ' + issue.message;
      const hint =
        hints.get(String(issue.path[0])) ??
        (issue.path.length
          ? 'expected a list of non-empty strings'
          : 'expected a JSON object');
      return '- ' + field + ': ' + hint;
    })
    .join('\n');
}

async function main() {
  const file = process.argv[2];
  if (!file || process.argv.length !== 3) {
    console.error('Usage: profile:local <settings.json>');
    process.exitCode = 1;
    return;
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: false,
    abortOnError: false,
  });
  try {
    if (app.get(ConfigService).get('NODE_ENV') === 'production') {
      console.error('Updating demo settings is disabled in production.');
      process.exitCode = 1;
      return;
    }
    const settings: unknown = JSON.parse(await readFile(file, 'utf8'));
    await app.get(CandidateService).saveSettings(demoOwnerId, settings);
    console.log('Demo search settings saved.');
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  if (error instanceof ZodError) {
    console.error('Invalid settings:\n' + explainSettings(error));
  } else if (error instanceof SyntaxError) {
    console.error('Invalid JSON. Check the settings file syntax.');
  } else {
    console.error(
      'Cannot save settings. Check the JSON file, database and demo seed.',
    );
  }
  process.exitCode = 1;
});
