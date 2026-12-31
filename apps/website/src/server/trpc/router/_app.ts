import { router } from "../trpc";
import { adminActivityFeedRouter } from "./admin/activity-feed";
import { adminBingosRouter } from "./admin/bingos";
import { adminCalendarEventsRouter } from "./admin/calendar-events";
import { adminFormsRouter } from "./admin/forms";
import { adminNotificationsRouter } from "./admin/notifications";
import { adminRoundsChecksRouter } from "./admin/rounds-checks";
import { adminShortLinksRouter } from "./admin/short-links";
import { adminShowAndTellRouter } from "./admin/show-and-tell";
import { adminStreamSegmentsRouter } from "./admin/stream-segments";
import { adminTwitchRouter } from "./admin/twitch";
import { adminUsersRouter } from "./admin/users";
import { adminWishlistRouter } from "./admin/wishlist";
import { authRouter } from "./auth";
import { bingosRouter } from "./bingos";
import { calendarEventsRouter } from "./calendar-events";
import { donationsRouter } from "./donations";
import { formsRouter } from "./forms";
import { notificationsRouter } from "./notifications";
import { pushSubscriptionRouter } from "./push/subscription";
import { queueTasksRouter } from "./queue-tasks";
import { showAndTellRouter } from "./show-and-tell";
import { streamRouter } from "./stream";
import { streamSegmentsRouter } from "./stream-segments";
import { wishlistRouter } from "./wishlist";

export const appRouter = router({
  adminActivityFeed: adminActivityFeedRouter,
  adminBingos: adminBingosRouter,
  adminCalendarEvents: adminCalendarEventsRouter,
  adminForms: adminFormsRouter,
  adminShortLinks: adminShortLinksRouter,
  adminNotifications: adminNotificationsRouter,
  adminShowAndTell: adminShowAndTellRouter,
  adminRoundsChecks: adminRoundsChecksRouter,
  adminStreamSegments: adminStreamSegmentsRouter,
  adminTwitch: adminTwitchRouter,
  adminUsersRouter: adminUsersRouter,
  donations: donationsRouter,
  wishlist: wishlistRouter,
  adminWishlist: adminWishlistRouter,
  auth: authRouter,
  bingos: bingosRouter,
  calendarEvents: calendarEventsRouter,
  forms: formsRouter,
  notifications: notificationsRouter,
  pushSubscription: pushSubscriptionRouter,
  queueTasks: queueTasksRouter,
  showAndTell: showAndTellRouter,
  stream: streamRouter,
  streamSegments: streamSegmentsRouter,
});

// export type definition of API
export type AppRouter = typeof appRouter;
