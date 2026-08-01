-- RedefineTables
-- Locally imported sources have no YouTube URL/id, so both columns become
-- nullable. The unique index on youtube_id still guards YouTube-backed rows
-- (SQLite unique indexes ignore NULLs).
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_video_source" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "youtube_url" TEXT,
    "youtube_id" TEXT,
    "title" TEXT NOT NULL,
    "total_duration_seconds" REAL NOT NULL,
    "width" INTEGER,
    "height" INTEGER,
    "source_path" TEXT,
    "downloaded" BOOLEAN NOT NULL DEFAULT false,
    "exhausted" BOOLEAN NOT NULL DEFAULT false,
    "quarantined" BOOLEAN NOT NULL DEFAULT false,
    "next_offset_seconds" REAL NOT NULL DEFAULT 0,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
INSERT INTO "new_video_source" ("id", "youtube_url", "youtube_id", "title", "total_duration_seconds", "width", "height", "source_path", "downloaded", "exhausted", "quarantined", "next_offset_seconds", "created_at", "updated_at") SELECT "id", "youtube_url", "youtube_id", "title", "total_duration_seconds", "width", "height", "source_path", "downloaded", "exhausted", "quarantined", "next_offset_seconds", "created_at", "updated_at" FROM "video_source";
DROP TABLE "video_source";
ALTER TABLE "new_video_source" RENAME TO "video_source";
CREATE UNIQUE INDEX "video_source_youtube_id_key" ON "video_source"("youtube_id");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
