/**
 * Notifications module — public API.
 * Owns: the IntegrationLog table and the Slack message for a HOT lead.
 * Depends on: the Slack integration and shared (reads the Lead row it notifies about).
 */
export type * from "./notification.types";
export { notifyHotLead, notifyHotLeadSafely, slackConfigured, getNotificationStatus } from "./notification.service";
export { createNotificationRouter } from "./notification.routes";
