-- RedefineTables
-- Deleting an audio_message now cascades to its video_jobs and
-- generated_videos (platform_usage already cascades off generated_video).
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
    CONSTRAINT "generated_video_audio_message_id_fkey" FOREIGN KEY ("audio_message_id") REFERENCES "audio_message" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "generated_video_video_clip_id_fkey" FOREIGN KEY ("video_clip_id") REFERENCES "video_clip" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "generated_video_soundtrack_id_fkey" FOREIGN KEY ("soundtrack_id") REFERENCES "soundtrack" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "generated_video_platform_fkey" FOREIGN KEY ("platform") REFERENCES "social_network" ("slug") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_generated_video" ("audio_message_id", "created_at", "duration_seconds", "id", "output_path", "platform", "soundtrack_id", "video_clip_id") SELECT "audio_message_id", "created_at", "duration_seconds", "id", "output_path", "platform", "soundtrack_id", "video_clip_id" FROM "generated_video";
DROP TABLE "generated_video";
ALTER TABLE "new_generated_video" RENAME TO "generated_video";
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
    CONSTRAINT "video_job_audio_message_id_fkey" FOREIGN KEY ("audio_message_id") REFERENCES "audio_message" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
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
