-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Lead" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "company" TEXT,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "category" TEXT,
    "categoryRank" INTEGER NOT NULL DEFAULT 0,
    "aiSummary" TEXT,
    "aiNextAction" TEXT,
    "aiRaw" TEXT,
    "analysisStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "analysisError" TEXT,
    "analyzedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
INSERT INTO "new_Lead" ("aiNextAction", "aiRaw", "aiSummary", "analysisError", "analysisStatus", "analyzedAt", "category", "company", "createdAt", "email", "id", "message", "name", "phone", "status", "updatedAt") SELECT "aiNextAction", "aiRaw", "aiSummary", "analysisError", "analysisStatus", "analyzedAt", "category", "company", "createdAt", "email", "id", "message", "name", "phone", "status", "updatedAt" FROM "Lead";
DROP TABLE "Lead";
ALTER TABLE "new_Lead" RENAME TO "Lead";
CREATE UNIQUE INDEX "Lead_email_key" ON "Lead"("email");
CREATE INDEX "Lead_status_idx" ON "Lead"("status");
CREATE INDEX "Lead_category_idx" ON "Lead"("category");
CREATE INDEX "Lead_categoryRank_createdAt_idx" ON "Lead"("categoryRank", "createdAt");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
