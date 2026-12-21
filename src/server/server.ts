import { env } from "@/server/config/env";
import { prisma } from "@/server/shared/db/prisma";
import { BackgroundTasks } from "@/server/shared/utils/background-tasks";
import { createApp } from "@/server/app";

/** Process entry point: start listening, and shut down gracefully on SIGINT/SIGTERM. */

const SHUTDOWN_GRACE_MS = 10_000;

const background = new BackgroundTasks();
const app = createApp({ background });

const server = app.listen(env.API_PORT, () => {
  console.log(`[api] listening on http://localhost:${env.API_PORT} (${env.NODE_ENV})`);
});

let stopping = false;
async function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(`[api] ${signal}: closing`);
  // Stop taking new requests, let in-flight ones finish, then give background
  // AI/Slack work a short grace period before exiting.
  server.close();
  const left = await background.drain(SHUTDOWN_GRACE_MS);
  if (left > 0) console.warn(`[api] ${left} background task(s) still running at exit; their leads stay PENDING`);
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
