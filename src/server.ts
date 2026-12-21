import "dotenv/config";
import mongoose from "mongoose";
import app from "./app";
import { connectDatabase, env } from "./config/db";

async function startServer(): Promise<void> {
  let shuttingDown = false;
  let retryTimer: NodeJS.Timeout | undefined;
  let dbAttempt: Promise<void> = Promise.resolve();

  const server = app.listen(env.port, () => {
    console.log(`API listening on port ${env.port} (${env.nodeEnv}).`);
  });

  const connectWithRetry = (): void => {
    if (shuttingDown) return;
    dbAttempt = connectDatabase().catch((error: unknown) => {
      if (shuttingDown) return;
      console.error("Database connection failed; retrying in 5s:", error);
      retryTimer = setTimeout(connectWithRetry, 5_000);
    });
  };
  connectWithRetry();
  const shutdown = (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (retryTimer) clearTimeout(retryTimer);
    console.log(`${signal} received; shutting down.`);

    const timeout = setTimeout(() => {
      console.error("Graceful shutdown timed out.");
      process.exit(1);
    }, 10_000);
    timeout.unref();

    server.close(() => {
      void dbAttempt.then(() => mongoose.disconnect()).then(() => {
        clearTimeout(timeout);
        process.exit(0);
      }).catch((error: unknown) => {
        console.error("Database shutdown failed:", error);
        process.exit(1);
      });
    });
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

startServer().catch((error: unknown) => {
  console.error("Server startup failed:", error);
  process.exit(1);
});
