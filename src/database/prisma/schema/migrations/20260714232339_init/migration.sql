-- CreateTable
CREATE TABLE "audio_message" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "label" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "queued" BOOLEAN NOT NULL DEFAULT false,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "video_source" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "youtube_url" TEXT NOT NULL,
    "youtube_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "total_duration_seconds" REAL NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "source_path" TEXT,
    "downloaded" BOOLEAN NOT NULL DEFAULT false,
    "exhausted" BOOLEAN NOT NULL DEFAULT false,
    "next_offset_seconds" REAL NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "video_clip" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "video_source_id" TEXT NOT NULL,
    "start_seconds" REAL NOT NULL,
    "end_seconds" REAL NOT NULL,
    "duration_seconds" REAL NOT NULL,
    "clip_path" TEXT,
    "aspect_path" TEXT,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "video_clip_video_source_id_fkey" FOREIGN KEY ("video_source_id") REFERENCES "video_source" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "soundtrack" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "label" TEXT NOT NULL,
    "audio_path" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "video_job" (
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
    CONSTRAINT "video_job_generated_video_id_fkey" FOREIGN KEY ("generated_video_id") REFERENCES "generated_video" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "generated_video" (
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
    CONSTRAINT "generated_video_soundtrack_id_fkey" FOREIGN KEY ("soundtrack_id") REFERENCES "soundtrack" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "platform_usage" (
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
    CONSTRAINT "platform_usage_video_clip_id_fkey" FOREIGN KEY ("video_clip_id") REFERENCES "video_clip" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "audio_message_value_key" ON "audio_message"("value");

-- CreateIndex
CREATE UNIQUE INDEX "video_source_youtube_id_key" ON "video_source"("youtube_id");

-- CreateIndex
CREATE INDEX "video_clip_video_source_id_idx" ON "video_clip"("video_source_id");

-- CreateIndex
CREATE UNIQUE INDEX "video_job_generated_video_id_key" ON "video_job"("generated_video_id");

-- CreateIndex
CREATE INDEX "video_job_status_created_at_idx" ON "video_job"("status", "created_at");

-- CreateIndex
CREATE INDEX "platform_usage_platform_idx" ON "platform_usage"("platform");

-- CreateIndex
CREATE UNIQUE INDEX "platform_usage_platform_audio_message_id_key" ON "platform_usage"("platform", "audio_message_id");

-- CreateIndex
CREATE UNIQUE INDEX "platform_usage_platform_video_clip_id_key" ON "platform_usage"("platform", "video_clip_id");
