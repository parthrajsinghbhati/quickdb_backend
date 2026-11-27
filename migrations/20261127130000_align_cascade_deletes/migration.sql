BEGIN;

ALTER TABLE "Table"
  DROP CONSTRAINT "Table_databaseId_fkey",
  ADD CONSTRAINT "Table_databaseId_fkey"
    FOREIGN KEY ("databaseId") REFERENCES "Database"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Record"
  DROP CONSTRAINT "Record_tableId_fkey",
  ADD CONSTRAINT "Record_tableId_fkey"
    FOREIGN KEY ("tableId") REFERENCES "Table"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
