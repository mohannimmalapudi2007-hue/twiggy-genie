import { config } from "./config.js";
import { logger } from "./logger.js";
import { createApp } from "./app.js";
import { closeDb, getDb } from "./db/index.js";
import { OrderSimulator } from "./services/simulator.js";

const db = config.DATABASE_URL ? getDb() : undefined;
const simulator = db ? new OrderSimulator(db, config.SIM_STEP_SECONDS) : undefined;

if (simulator) {
  simulator.start(5000);
}

const app = createApp({ db, simulator });

const server = app.listen(config.PORT, () => {
  logger.info(
    { port: config.PORT, env: config.NODE_ENV, dbConfigured: Boolean(db) },
    "Twiggy Genie server listening"
  );
});

function shutdown(signal: string) {
  logger.info({ signal }, "Shutting down gracefully");
  simulator?.stop();
  server.close(async () => {
    await closeDb();
    logger.info("HTTP server and DB pool closed");
    process.exit(0);
  });
  setTimeout(() => {
    logger.error("Forced shutdown after timeout");
    process.exit(1);
  }, 10_000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
