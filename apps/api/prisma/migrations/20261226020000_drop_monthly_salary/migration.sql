BEGIN;

LOCK TABLE jobs IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM jobs
    WHERE monthly_salary_usd IS NOT NULL AND (
      salary_min IS DISTINCT FROM monthly_salary_usd
      OR salary_max IS DISTINCT FROM monthly_salary_usd
      OR salary_currency IS DISTINCT FROM 'USD'
      OR salary_period IS DISTINCT FROM 'MONTH'
    )
  ) THEN
    RAISE EXCEPTION 'Salary backfill mismatch. Keeping monthly_salary_usd.';
  END IF;
END $$;

ALTER TABLE jobs DROP COLUMN monthly_salary_usd;

COMMIT;
