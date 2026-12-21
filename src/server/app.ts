import express, { type Express } from "express";
import { dashboardAuth, env } from "@/server/config/env";
import { basicAuth } from "@/server/shared/middleware/basic-auth";
import { errorHandler, notFound } from "@/server/shared/middleware/error-handler";
import { rateLimit } from "@/server/shared/middleware/rate-limit";
import { sameOrigin } from "@/server/shared/middleware/same-origin";
import { securityHeaders } from "@/server/shared/middleware/security-headers";
import { BackgroundTasks } from "@/server/shared/utils/background-tasks";
import { RateLimiter } from "@/server/shared/utils/rate-limiter";
import { createLeadRouter } from "@/server/modules/leads";
import { createAnalysisRouter } from "@/server/modules/analysis";
import { createNotificationRouter } from "@/server/modules/notifications";
import { enrichLead, enrichLeadInBackground } from "@/server/workflows/lead-enrichment";

export type AppOptions = {
  /** Login for every /api route; `null` turns it off. Default: DASHBOARD_USER / DASHBOARD_PASSWORD. */
  auth?: { user: string; password: string } | null;
  /** Browser origins allowed to make writes (CSRF). Default: the frontend's APP_BASE_URL. */
  allowedOrigins?: string[];
  /** Where after-response work runs. Tests pass their own to run it on demand. */
  background?: Pick<BackgroundTasks, "run">;
};

/**
 * Builds the Express app without listening, so tests can import it.
 * Request pipeline (same order as the old Next.js proxy):
 *   security headers → login → same-origin check on writes → rate limits → module routers → errors
 */
export function createApp(options: AppOptions = {}): Express {
  const auth = options.auth === undefined ? dashboardAuth : options.auth;
  const allowedOrigins = options.allowedOrigins ?? [new URL(env.APP_BASE_URL).origin];
  const background = options.background ?? new BackgroundTasks();

  // New instances per app: limits are per process (see RateLimiter).
  const createLimiter = new RateLimiter(20, 60_000); // lead creation: generous for humans, stops floods
  const actionLimiter = new RateLimiter(10, 60_000); // AI and Slack cost money / can spam a channel

  const app = express();
  app.disable("x-powered-by");
  app.use(securityHeaders);

  // Liveness probe for process managers; reveals nothing, so it is outside the login.
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.use(basicAuth(auth));
  app.use("/api", sameOrigin(allowedOrigins));
  app.post("/api/leads", rateLimit(createLimiter));
  app.post(["/api/leads/:id/analyze", "/api/leads/:id/notify"], rateLimit(actionLimiter));

  // Modules don't import workflows: the cross-module flow is wired in here.
  app.use(
    "/api/leads",
    createLeadRouter({
      onLeadContentChanged: (id) => background.run(() => enrichLeadInBackground(id)),
    }),
  );
  app.use("/api", createAnalysisRouter({ runAnalysis: enrichLead }));
  app.use("/api", createNotificationRouter());

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
