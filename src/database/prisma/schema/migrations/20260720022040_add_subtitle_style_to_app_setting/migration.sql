-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_app_setting" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'app',
    "default_voice_id" TEXT NOT NULL DEFAULT '',
    "font" TEXT NOT NULL DEFAULT 'default',
    "subtitle_size" INTEGER NOT NULL DEFAULT 48,
    "subtitle_position" TEXT NOT NULL DEFAULT 'bottom',
    "created_at" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" DATETIME NOT NULL
);
INSERT INTO "new_app_setting" ("created_at", "default_voice_id", "font", "id", "updated_at") SELECT "created_at", "default_voice_id", "font", "id", "updated_at" FROM "app_setting";
DROP TABLE "app_setting";
ALTER TABLE "new_app_setting" RENAME TO "app_setting";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
