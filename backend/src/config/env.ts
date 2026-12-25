import {
  integerText,
  invalid,
  oneOf,
  text,
  valid,
  validateObject,
  withDefault,
  type Field,
  type Validated,
} from "@/shared/validation/validate";

export type Env = {
  NODE_ENV: "development" | "test" | "production";
  /** Not PORT: tools that start the frontend often set PORT, and the two processes must not share it. */
  API_PORT: number;
  DATABASE_URL: string;
  ANTHROPIC_API_KEY?: string;
  ANTHROPIC_MODEL: string;
  SLACK_BOT_TOKEN?: string;
  SLACK_CHANNEL_ID?: string;
  /** How many reverse proxies are in front of the API. 0 = X-Forwarded-For is ignored (clients can fake it). */
  TRUST_PROXY: number;
  /** The frontend's public URL: links in Slack, and the only browser origin allowed (CORS and CSRF). */
  APP_BASE_URL: string;
  DASHBOARD_USER?: string;
  DASHBOARD_PASSWORD?: string;
  /** Parent domain when frontend and API use different hosts, e.g. example.com for app. and api. */
  SESSION_COOKIE_DOMAIN?: string;
};

const raw = text({ trim: false });

/** Unset and "" both mean "not configured": the API runs without AI, Slack or a login. */
const setting: Field<string | undefined> = (value) => {
  if (value === undefined || value === "") return valid(undefined);
  return raw(value);
};

const url: Field<string> = (value) => {
  const checked = text()(value);
  if (!checked.ok) return checked;
  return URL.canParse(checked.value) ? checked : invalid("Invalid URL");
};

export function validateEnv(source: Record<string, string | undefined>): Validated<Env> {
  return validateObject<Env>(
    source,
    {
      NODE_ENV: withDefault(oneOf(["development", "test", "production"]), "development"),
      API_PORT: withDefault(integerText({ min: 1, max: 65535 }), 4000),
      DATABASE_URL: text({ trim: false, min: 1 }),
      ANTHROPIC_API_KEY: setting,
      ANTHROPIC_MODEL: withDefault(raw, "claude-opus-5-5"),
      SLACK_BOT_TOKEN: setting,
      SLACK_CHANNEL_ID: setting,
      TRUST_PROXY: withDefault(integerText({ min: 0 }), 0),
      APP_BASE_URL: withDefault(url, "http://localhost:3000"),
      DASHBOARD_USER: setting,
      DASHBOARD_PASSWORD: setting,
      SESSION_COOKIE_DOMAIN: setting,
    },
    { unknownKeys: "ignore" },
  );
}

// Checked once at startup: a bad value stops the server instead of failing later.
const checked = validateEnv(process.env);
if (!checked.ok) {
  // Names only: never print values, they may be secrets.
  throw new Error(`Invalid environment configuration: ${checked.issues.map((i) => i.path).join(", ")}`);
}

export const env = checked.value;

/** Login for the API and the frontend's pages: on only when both values are set. */
export const dashboardAuth =
  env.DASHBOARD_USER && env.DASHBOARD_PASSWORD
    ? { user: env.DASHBOARD_USER, password: env.DASHBOARD_PASSWORD }
    : null;
