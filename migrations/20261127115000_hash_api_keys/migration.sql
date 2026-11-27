BEGIN;

ALTER TABLE "ApiKey" ADD COLUMN "keyDigest" TEXT, ADD COLUMN "keyPrefix" TEXT;

UPDATE "ApiKey"
SET "keyDigest" = encode(sha256(convert_to("key", 'UTF8')), 'hex'),
    "keyPrefix" = left("key", 11);

ALTER TABLE "ApiKey"
  ALTER COLUMN "keyDigest" SET NOT NULL,
  ALTER COLUMN "keyPrefix" SET NOT NULL;

CREATE UNIQUE INDEX "ApiKey_keyDigest_key" ON "ApiKey"("keyDigest");

ALTER TABLE "ApiKey" DROP COLUMN "key";

COMMIT;
