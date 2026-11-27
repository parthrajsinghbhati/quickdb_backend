export function ownedDatabases(userId: number) {
  return { userId };
}

export function ownedTables(userId: number) {
  return { database: ownedDatabases(userId) };
}
