-- AlterTable
ALTER TABLE "audio_message" ADD COLUMN "gender" TEXT NOT NULL DEFAULT 'female';

-- AlterTable
ALTER TABLE "video_source" ADD COLUMN "quarantined" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "voice" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "voice_id" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "gender" TEXT NOT NULL,
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "voice_voice_id_key" ON "voice"("voice_id");

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_app_setting" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'app',
    "font" TEXT NOT NULL DEFAULT 'default',
    "subtitle_size" INTEGER NOT NULL DEFAULT 48,
    "subtitle_position" TEXT NOT NULL DEFAULT 'bottom',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
INSERT INTO "new_app_setting" ("created_at", "font", "id", "subtitle_position", "subtitle_size", "updated_at") SELECT "created_at", "font", "id", "subtitle_position", "subtitle_size", "updated_at" FROM "app_setting";
DROP TABLE "app_setting";
ALTER TABLE "new_app_setting" RENAME TO "app_setting";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
