BEGIN;

ALTER TABLE "jobs" ADD COLUMN "fallback_url" TEXT;

-- Preserve any pre-import rows without guessing which query parameters identify a job.
UPDATE "jobs" SET "fallback_url" = "original_url" WHERE "external_id" IS NULL;

ALTER TABLE "jobs" ADD CONSTRAINT "jobs_one_identity"
    CHECK (num_nonnulls("external_id", "fallback_url") = 1);

CREATE UNIQUE INDEX "jobs_source_external_id_key" ON "jobs"("source", "external_id");
CREATE UNIQUE INDEX "jobs_source_fallback_url_key" ON "jobs"("source", "fallback_url");

COMMIT;
