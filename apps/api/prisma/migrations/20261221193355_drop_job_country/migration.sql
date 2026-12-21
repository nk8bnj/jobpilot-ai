BEGIN;

-- Prevent writes between checking the backfill and dropping the legacy column.
LOCK TABLE "jobs" IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "jobs"
    WHERE "country" IS NOT NULL
      AND ("location_scope" <> 'RESTRICTED'
        OR array_position("countries", "country") IS NULL)
  ) THEN
    RAISE EXCEPTION 'Cannot drop jobs.country: legacy country missing from countries';
  END IF;
END $$;

ALTER TABLE "jobs" DROP COLUMN "country";

COMMIT;
