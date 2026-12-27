CREATE TABLE "himalayas_closures" (
    "external_id" TEXT PRIMARY KEY,
    "source_updated_at" TIMESTAMPTZ(3) NOT NULL,
    "retain_until" TIMESTAMPTZ(3) NOT NULL
);

CREATE INDEX "himalayas_closures_retain_until_idx" ON "himalayas_closures" ("retain_until");
