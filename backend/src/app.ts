import cors from "cors";
import express, { type Express } from "express";
import { dashboardAuth, env } from "@/config/env";
import { checkLogin, requireLogin } from "@/shared/middleware/auth";
import { errorHandler, notFound } from "@/shared/middleware/error-handler";
import { rateLimit } from "@/shared/middleware/rate-limit";
import { sameOrigin } from "@/shared/middleware/same-origin";
import { securityHeaders } from "@/shared/middleware/security-headers";
import { BackgroundTasks } from "@/shared/utils/background-tasks";
import { RateLimiter } from "@/shared/utils/rate-limiter";
import { createLeadRouter } from "@/modules/leads";
import { createAnalysisRouter } from "@/modules/analysis";
import { createNotificationRouter } from "@/modules/notifications";
import { enrichLead, enrichLeadInBackground } from "@/workflows/lead-enrichment";

export type AppOptions = {
  auth?: { user: string; password: string } | null;
  allowedOrigins?: string[];
  trustProxy?: number;
  background?: Pick<BackgroundTasks, "run">;
};

export function createApp(options: AppOptions = {}): Express {
  const auth = options.auth === undefined ? dashboardAuth : options.auth;
  const allowedOrigins = options.allowedOrigins ?? [new URL(env.APP_BASE_URL).origin];
  const background = options.background ?? new BackgroundTasks();

  const createLimiter = new RateLimiter(20, 60_000);
  const actionLimiter = new RateLimiter(10, 60_000);

  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", options.trustProxy ?? env.TRUST_PROXY);
  app.use(securityHeaders);
  // Before the login, so browsers can read a 401 and preflights pass without credentials.
  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "DELETE"],
      allowedHeaders: ["Content-Type"],
      exposedHeaders: ["Retry-After"],
      maxAge: 600,
    }),
  );

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.get(
    "/api/auth/check",
    checkLogin(auth, { secure: env.APP_BASE_URL.startsWith("https:"), domain: env.SESSION_COOKIE_DOMAIN }),
  );
  app.use(requireLogin(auth));
  app.use("/api", sameOrigin(allowedOrigins));
  app.post("/api/leads", rateLimit(createLimiter));
  app.post(["/api/leads/:id/analyze", "/api/leads/:id/notify"], rateLimit(actionLimiter));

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
