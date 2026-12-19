import { TRPCError } from "@trpc/server";
import type { ZodType } from "zod";

import { batchedCreateNotificationPushesTask } from "@/server/queue/tasks/batched-create-notification-pushes";
import { batchedRetryNotificationPushesTask } from "@/server/queue/tasks/batched-retry-notification-pushes";
import { sendPushTask } from "@/server/queue/tasks/send-push";
import { trackShortLinkClickTask } from "@/server/queue/tasks/track-short-link-click";
import { queueProcedure, router } from "@/server/trpc/trpc";
import type { QueueTask } from "@/server/utils/queue";

export const queueTasks = {
  batchedCreateNotificationPushes: batchedCreateNotificationPushesTask,
  batchedRetryNotificationPushes: batchedRetryNotificationPushesTask,
  sendPush: sendPushTask,
  trackShortLinkClick: trackShortLinkClickTask,
};

function createQueueProcedure<T extends ZodType>(task: QueueTask<T>) {
  return queueProcedure.input(task.schema).mutation(async ({ input }) => {
    if (!(await task.run(input))) {
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    }
    return true;
  });
}

export const queueTasksRouter = router({
  batchedCreateNotificationPushes: createQueueProcedure(
    queueTasks.batchedCreateNotificationPushes,
  ),
  batchedRetryNotificationPushes: createQueueProcedure(
    queueTasks.batchedRetryNotificationPushes,
  ),
  sendPush: createQueueProcedure(queueTasks.sendPush),
  trackShortLinkClick: createQueueProcedure(queueTasks.trackShortLinkClick),
});
