-- CreateEnum
CREATE TYPE "FilterStatus" AS ENUM ('MATCH', 'REJECTED', 'INCOMPLETE');

-- CreateTable
CREATE TABLE "filter_decisions" (
    "profile_id" UUID NOT NULL,
    "job_id" UUID NOT NULL,
    "status" "FilterStatus" NOT NULL,
    "reasons" TEXT[],
    "eligible" BOOLEAN NOT NULL,
    "evaluated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "filter_decisions_pkey" PRIMARY KEY ("profile_id","job_id")
);

-- AddForeignKey
ALTER TABLE "filter_decisions" ADD CONSTRAINT "filter_decisions_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "profiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "filter_decisions" ADD CONSTRAINT "filter_decisions_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "jobs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
