export type SlackConfig = { token?: string; channel?: string };

/** Result of one Slack delivery (after retries). */
export type NotifyResult = {
  success: boolean;
  /** Slack's own error code or our label (NOT_CONFIGURED, TIMEOUT, NETWORK_ERROR…). */
  error?: string;
  statusCode?: number;
  attempts: number;
};

/** Injected I/O so tests can fake the network and the clock. */
export type SlackDeps = {
  fetch: typeof fetch;
  sleep: (ms: number) => Promise<void>;
};

export type HotLeadMessage = {
  name: string;
  company: string | null;
  category: string;
  summary: string | null;
  nextAction: string | null;
  url: string;
};

/** What happened when we tried to notify about a lead. */
export type NotifyOutcome =
  | { status: "SENT"; attempts: number }
  | { status: "FAILED"; error: string; attempts: number }
  | { status: "SKIPPED"; reason: "NOT_HOT" | "ALREADY_SENT" | "NOT_CONFIGURED" };
