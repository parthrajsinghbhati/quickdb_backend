BEGIN;

CREATE TABLE "ApiKeyGrant" (
  "apiKeyId" INTEGER NOT NULL,
  "tableId" INTEGER NOT NULL,
  "canWrite" BOOLEAN NOT NULL DEFAULT false,
  CONSTRAINT "ApiKeyGrant_pkey" PRIMARY KEY ("apiKeyId", "tableId"),
  CONSTRAINT "ApiKeyGrant_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "ApiKey"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ApiKeyGrant_tableId_fkey" FOREIGN KEY ("tableId") REFERENCES "Table"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ApiKeyGrant_tableId_idx" ON "ApiKeyGrant"("tableId");

INSERT INTO "ApiKeyGrant" ("apiKeyId", "tableId", "canWrite")
SELECT key."id", t."id", true
FROM "ApiKey" AS key
JOIN "Database" AS db ON db."userId" = key."userId"
JOIN "Table" AS t ON t."databaseId" = db."id";

COMMIT;
