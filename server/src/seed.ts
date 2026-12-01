import { createTaskStore } from "./db";

const shouldReset = process.argv.includes("--reset");
const store = createTaskStore();

try {
  const inserted = shouldReset ? store.reseed() : store.seedIfEmpty();
  if (inserted > 0) {
    console.log(`Seeded ${inserted} tasks into SQLite.`);
  } else {
    console.log("Database already contains tasks. Pass --reset to replace them.");
  }
} finally {
  store.close();
}
