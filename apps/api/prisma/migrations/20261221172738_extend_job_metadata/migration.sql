BEGIN;

-- CreateEnum
CREATE TYPE "LocationScope" AS ENUM ('UNKNOWN', 'WORLDWIDE', 'RESTRICTED');

-- CreateEnum
CREATE TYPE "Seniority" AS ENUM ('ENTRY', 'JUNIOR', 'MID', 'SENIOR', 'LEAD', 'EXECUTIVE', 'OTHER');

-- CreateEnum
CREATE TYPE "EmploymentType" AS ENUM ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'TEMPORARY', 'INTERNSHIP', 'VOLUNTEER', 'OTHER');

-- AlterTable
ALTER TABLE "jobs"
  ADD COLUMN "countries" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "employment_type" "EmploymentType",
  ADD COLUMN "expires_at" TIMESTAMPTZ(3),
  ADD COLUMN "location_scope" "LocationScope" NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN "seniority" "Seniority"[] NOT NULL DEFAULT ARRAY[]::"Seniority"[],
  ADD COLUMN "source_updated_at" TIMESTAMPTZ(3),
  ADD COLUMN "utc_offsets" DOUBLE PRECISION[] NOT NULL DEFAULT ARRAY[]::DOUBLE PRECISION[],
  ALTER COLUMN "published_at" DROP NOT NULL;

-- A missing legacy country gives no evidence of worldwide eligibility.
UPDATE "jobs"
SET "countries" = ARRAY["country"], "location_scope" = 'RESTRICTED'
WHERE "country" IS NOT NULL;

ALTER TABLE "jobs" ADD CONSTRAINT "jobs_location_scope_consistency" CHECK (
  ("location_scope" = 'RESTRICTED' AND cardinality("countries") > 0
    AND array_position("countries", NULL) IS NULL)
  OR ("location_scope" IN ('UNKNOWN', 'WORLDWIDE') AND cardinality("countries") = 0)
);

-- Verify the one-time backfill before committing. Future jobs may have multiple countries.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "jobs"
    WHERE ("country" IS NOT NULL AND "countries" IS DISTINCT FROM ARRAY["country"])
       OR ("country" IS NULL AND "location_scope" <> 'UNKNOWN')
  ) THEN
    RAISE EXCEPTION 'Job country backfill failed';
  END IF;
END $$;

COMMIT;
