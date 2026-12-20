-- CreateEnum
CREATE TYPE "AnalysisError" AS ENUM ('INVALID_JSON', 'INVALID_RESPONSE');

-- CreateTable
CREATE TABLE "job_matches" (
    "id" UUID NOT NULL,
    "profile_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "resume_id" UUID NOT NULL,
    "rules_version" TEXT NOT NULL,
    "score" INTEGER,
    "matches" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "gaps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "unknowns" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "error" "AnalysisError",
    "evaluated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "job_matches_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "job_matches_profile_id_job_id_resume_id_rules_version_key" ON "job_matches"("profile_id", "job_id", "resume_id", "rules_version");

-- AddForeignKey
ALTER TABLE "job_matches" ADD CONSTRAINT "job_matches_profile_id_job_id_fkey" FOREIGN KEY ("profile_id", "job_id") REFERENCES "filter_decisions"("profile_id", "job_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_matches" ADD CONSTRAINT "job_matches_resume_id_fkey" FOREIGN KEY ("resume_id") REFERENCES "resumes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "job_matches" ADD CONSTRAINT "job_matches_result_check"
    CHECK (num_nonnulls("score", "error") = 1 AND ("score" IS NULL OR "score" BETWEEN 0 AND 100));
