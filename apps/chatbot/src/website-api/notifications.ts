import type { AppRouter } from "@alveusgg/alveusgg-website";
import type { inferRouterInputs } from "@trpc/server";

import { api, callApi } from "@/website-api/index";

type NotificationData =
  inferRouterInputs<AppRouter>["notifications"]["createNotification"];

// Mirrors the limits in the website's data/notifications
export const notificationTitleMaxLength = 100;
export const notificationTextMaxLength = 180;
export const notificationUrlMaxLength = 191;

export async function createNotification(data: NotificationData) {
  await callApi(() => api.notifications.createNotification.mutate(data));
}
