BEGIN;

CREATE TYPE "SalaryPeriod" AS ENUM ('HOUR', 'DAY', 'WEEK', 'MONTH', 'YEAR');

ALTER TABLE jobs
  ADD COLUMN salary_min DECIMAL(15, 2),
  ADD COLUMN salary_max DECIMAL(15, 2),
  ADD COLUMN salary_currency VARCHAR(3),
  ADD COLUMN salary_period "SalaryPeriod",
  ADD CONSTRAINT jobs_salary_valid CHECK (
    (salary_min IS NULL AND salary_max IS NULL
      AND salary_currency IS NULL AND salary_period IS NULL)
    OR (
      (salary_min IS NOT NULL OR salary_max IS NOT NULL)
      AND salary_currency IS NOT NULL AND salary_currency ~ '^[A-Z]{3}$'
      AND salary_period IS NOT NULL
      AND (salary_min IS NULL OR salary_min > 0)
      AND (salary_max IS NULL OR salary_max > 0)
      AND (salary_min IS NULL OR salary_max IS NULL OR salary_min <= salary_max)
    )
  );

UPDATE jobs
SET salary_min = monthly_salary_usd,
    salary_max = monthly_salary_usd,
    salary_currency = 'USD',
    salary_period = 'MONTH'
WHERE monthly_salary_usd IS NOT NULL;

COMMIT;
