import "server-only";
import { z } from "zod";

// Validated once at startup. Optional keys let the app run without AI/Slack configured.
const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().optional().transform((v) => v || undefined),
  ANTHROPIC_MODEL: z.string().default("claude-sonnet-5-5"),
  SLACK_BOT_TOKEN: z.string().optional().transform((v) => v || undefined),
  SLACK_CHANNEL_ID: z.string().optional().transform((v) => v || undefined),
  APP_BASE_URL: z.string().url().default("http://localhost:3000"),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  // Names only — never print values, they may be secrets.
  const missing = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
  throw new Error(`Invalid environment configuration: ${missing}`);
}

export const env = parsed.data;
