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
  /** The frontend's public URL: used for links in Slack and as the allowed browser Origin. */
  APP_BASE_URL: z.string().url().default("http://localhost:3000"),
  DASHBOARD_USER: optional,
  DASHBOARD_PASSWORD: optional,
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // Names only — never print values, they may be secrets.
  const invalid = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
  throw new Error(`Invalid environment configuration: ${invalid}`);
}

export const env = parsed.data;

/** Login for the API: on only when both values are set (same rule as the frontend). */
export const dashboardAuth =
  env.DASHBOARD_USER && env.DASHBOARD_PASSWORD
    ? { user: env.DASHBOARD_USER, password: env.DASHBOARD_PASSWORD }
    : null;
