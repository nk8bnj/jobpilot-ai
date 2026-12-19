-- CreateEnum
CREATE TYPE "WorkMode" AS ENUM ('REMOTE', 'OFFICE', 'HYBRID');

-- CreateTable
CREATE TABLE "jobs" (
    "id" UUID NOT NULL,
    "source" TEXT NOT NULL,
    "external_id" TEXT,
    "original_url" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "company" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "published_at" TIMESTAMPTZ(3) NOT NULL,
    "work_mode" "WorkMode",
    "country" TEXT,
    "city" TEXT,
    "monthly_salary_usd" INTEGER,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);
