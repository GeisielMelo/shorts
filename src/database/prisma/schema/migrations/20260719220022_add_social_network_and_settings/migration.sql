-- CreateTable
CREATE TABLE "social_network" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "color" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateIndex
-- Created here (before the FK rebuilds) so the parent key exists and is unique
-- when the platform -> social_network.slug foreign keys are validated at commit.
CREATE UNIQUE INDEX "social_network_slug_key" ON "social_network"("slug");

-- Seed the platforms that already exist as plain string values so the new
-- foreign keys validate. defer_foreign_keys=ON below enforces FKs at COMMIT,
-- so these rows must exist first.
INSERT INTO "social_network" ("id", "slug", "label", "color", "enabled", "updated_at") VALUES
    ('a1f4c0de-0000-4000-8000-000000000001', 'kwai',   'Kwai',   '#f59e0b', true, CURRENT_TIMESTAMP),
    ('a1f4c0de-0000-4000-8000-000000000002', 'shorts', 'Shorts', '#ef4444', true, CURRENT_TIMESTAMP),
    ('a1f4c0de-0000-4000-8000-000000000003', 'tiktok', 'TikTok', '#22d3ee', true, CURRENT_TIMESTAMP);

-- Backfill any stray platform value left in existing data (retired platforms)
-- with a neutral entry, so the FK check never fails on unexpected slugs.
INSERT INTO "social_network" ("id", "slug", "label", "color", "enabled", "updated_at")
SELECT lower(hex(randomblob(16))), p."platform", p."platform", '#8a8a8a', false, CURRENT_TIMESTAMP
FROM (
    SELECT DISTINCT "platform" FROM "video_job"
    UNION SELECT DISTINCT "platform" FROM "generated_video"
    UNION SELECT DISTINCT "platform" FROM "platform_usage"
) p
WHERE p."platform" NOT IN (SELECT "slug" FROM "social_network");

-- CreateTable
CREATE TABLE "app_setting" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'app',
    "default_voice_id" TEXT NOT NULL DEFAULT '',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- Seed the singleton settings row.
INSERT INTO "app_setting" ("id", "updated_at") VALUES ('app', CURRENT_TIMESTAMP);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_generated_video" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "platform" TEXT NOT NULL,
    "audio_message_id" TEXT NOT NULL,
    "video_clip_id" TEXT NOT NULL,
    "soundtrack_id" TEXT,
    "output_path" TEXT NOT NULL,
    "duration_seconds" REAL NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "generated_video_audio_message_id_fkey" FOREIGN KEY ("audio_message_id") REFERENCES "audio_message" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generated_video_video_clip_id_fkey" FOREIGN KEY ("video_clip_id") REFERENCES "video_clip" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generated_video_soundtrack_id_fkey" FOREIGN KEY ("soundtrack_id") REFERENCES "soundtrack" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "generated_video_platform_fkey" FOREIGN KEY ("platform") REFERENCES "social_network" ("slug") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_generated_video" ("audio_message_id", "created_at", "duration_seconds", "id", "output_path", "platform", "soundtrack_id", "video_clip_id") SELECT "audio_message_id", "created_at", "duration_seconds", "id", "output_path", "platform", "soundtrack_id", "video_clip_id" FROM "generated_video";
DROP TABLE "generated_video";
ALTER TABLE "new_generated_video" RENAME TO "generated_video";
CREATE TABLE "new_platform_usage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "platform" TEXT NOT NULL,
    "generated_video_id" TEXT NOT NULL,
    "audio_message_id" TEXT,
    "video_source_id" TEXT,
    "video_clip_id" TEXT,
    "used_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "platform_usage_generated_video_id_fkey" FOREIGN KEY ("generated_video_id") REFERENCES "generated_video" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "platform_usage_audio_message_id_fkey" FOREIGN KEY ("audio_message_id") REFERENCES "audio_message" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "platform_usage_video_source_id_fkey" FOREIGN KEY ("video_source_id") REFERENCES "video_source" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "platform_usage_video_clip_id_fkey" FOREIGN KEY ("video_clip_id") REFERENCES "video_clip" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "platform_usage_platform_fkey" FOREIGN KEY ("platform") REFERENCES "social_network" ("slug") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_platform_usage" ("audio_message_id", "generated_video_id", "id", "platform", "used_at", "video_clip_id", "video_source_id") SELECT "audio_message_id", "generated_video_id", "id", "platform", "used_at", "video_clip_id", "video_source_id" FROM "platform_usage";
DROP TABLE "platform_usage";
ALTER TABLE "new_platform_usage" RENAME TO "platform_usage";
CREATE INDEX "platform_usage_platform_idx" ON "platform_usage"("platform");
CREATE UNIQUE INDEX "platform_usage_platform_audio_message_id_key" ON "platform_usage"("platform", "audio_message_id");
CREATE UNIQUE INDEX "platform_usage_platform_video_clip_id_key" ON "platform_usage"("platform", "video_clip_id");
CREATE TABLE "new_video_job" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "platform" TEXT NOT NULL,
    "audio_message_id" TEXT,
    "voice_id" TEXT NOT NULL,
    "soundtrack_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "current_step" TEXT NOT NULL DEFAULT 'audio',
    "error_message" TEXT,
    "generated_video_id" TEXT,
    "started_at" DATETIME,
    "completed_at" DATETIME,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL,
    CONSTRAINT "video_job_audio_message_id_fkey" FOREIGN KEY ("audio_message_id") REFERENCES "audio_message" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "video_job_soundtrack_id_fkey" FOREIGN KEY ("soundtrack_id") REFERENCES "soundtrack" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "video_job_generated_video_id_fkey" FOREIGN KEY ("generated_video_id") REFERENCES "generated_video" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "video_job_platform_fkey" FOREIGN KEY ("platform") REFERENCES "social_network" ("slug") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_video_job" ("audio_message_id", "completed_at", "created_at", "current_step", "error_message", "generated_video_id", "id", "platform", "soundtrack_id", "started_at", "status", "updated_at", "voice_id") SELECT "audio_message_id", "completed_at", "created_at", "current_step", "error_message", "generated_video_id", "id", "platform", "soundtrack_id", "started_at", "status", "updated_at", "voice_id" FROM "video_job";
DROP TABLE "video_job";
ALTER TABLE "new_video_job" RENAME TO "video_job";
CREATE UNIQUE INDEX "video_job_generated_video_id_key" ON "video_job"("generated_video_id");
CREATE INDEX "video_job_status_created_at_idx" ON "video_job"("status", "created_at");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
