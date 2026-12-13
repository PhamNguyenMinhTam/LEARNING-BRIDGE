import { config } from "dotenv";
import { fileURLToPath } from "node:url";
import { runMigrations, withAdmin } from "./admin.js";

import { seedDatabase } from "./seed.js";

const [command] = process.argv.slice(2);
const file = process.env.NODE_ENV === "test" ? ".env.test" : ".env";
config({
  path: fileURLToPath(new URL("../.." + "/" + file, import.meta.url)),
  quiet: true,
});

try {
  await withAdmin(process.env, async (connection, database) => {
    switch (command) {
      case "status":
      case "migrate":
        console.table(
          await runMigrations(connection, database, command === "migrate"),
        );
        break;
      case "seed-system":
      case "seed-demo":
        await seedDatabase(connection, database, command === "seed-demo");
        console.info("Seed completed for " + database + ".");
        break;
      case "seed-matching-demo": {
        const { seedMatchingDemo } = await import("./matching-demo.js");
        await seedMatchingDemo(connection, database);
        console.info(
          "Match Studio demo assignments initialized for " + database + ".",
        );
        break;
      }
      case "seed-demo-auth": {
        const { enableDemoAuth } = await import("./demo-auth.js");
        await enableDemoAuth(
          connection,
          database,
          process.env.DEMO_AUTH_PASSWORD,
        );
        console.info(
          "Synthetic authentication credentials initialized for " +
            database +
            ".",
        );
        break;
      }
      default:
        throw new Error("Unknown database command.");
    }
  });
} catch (error) {
  const code = (error as { code?: string }).code;
  console.error(
    code ? "Database command failed (" + code + ")." : (error as Error).message,
  );
  process.exitCode = 1;
}
