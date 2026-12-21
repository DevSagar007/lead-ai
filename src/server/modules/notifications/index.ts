/**
 * Notifications module — public API.
 * Owns: the IntegrationLog table and the Slack client.
 * Depends on: shared only (reads the Lead row it notifies about).
 */
export type * from "./types";
export { notifyHotLead, notifyHotLeadSafely, slackConfigured } from "./service";
