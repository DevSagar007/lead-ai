import { z } from "zod";

const optional = z.string().optional().transform((v) => v || undefined);

// Validated once at startup. Optional keys let the API run without AI, Slack or a login configured.
const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  /** Not PORT: tools that start the frontend often set PORT, and the two processes must not share it. */
  API_PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  DATABASE_URL: z.string().min(1),
  ANTHROPIC_API_KEY: optional,
  ANTHROPIC_MODEL: z.string().default("claude-opus-5-5"),
  SLACK_BOT_TOKEN: optional,
  SLACK_CHANNEL_ID: optional,
  /** How many reverse proxies are in front of the API. 0 = X-Forwarded-For is ignored (clients can fake it). */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  /** The frontend's public URL: links in Slack, and the only browser origin allowed (CORS and CSRF). */
  APP_BASE_URL: z.string().url().default("http://localhost:3000"),
  DASHBOARD_USER: optional,
  DASHBOARD_PASSWORD: optional,
  /** Parent domain when frontend and API use different hosts, e.g. example.com for app. and api. */
  SESSION_COOKIE_DOMAIN: optional,
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // Names only — never print values, they may be secrets.
  const invalid = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
  throw new Error(`Invalid environment configuration: ${invalid}`);
}

export const env = parsed.data;

/** Login for the API and the frontend's pages: on only when both values are set. */
export const dashboardAuth =
  env.DASHBOARD_USER && env.DASHBOARD_PASSWORD
    ? { user: env.DASHBOARD_USER, password: env.DASHBOARD_PASSWORD }
    : null;
