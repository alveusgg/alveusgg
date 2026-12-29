import type { ChatUser } from "@twurple/chat";

import { env } from "@/env";
import { getUserRoles } from "@/db/users";

type UserRoleCacheEntry = {
  roles: string[];
  expiresAt: number;
  isRefreshing: boolean;
};

const notificationsUserRole = "notifications";

export async function checkUserIsAllowedToSendNotifications(userId: string) {
  if (env.MODERATOR_USER_IDS.includes(userId)) {
    return true;
  }

  const useRoles = await getRolesForUser(userId);
  return useRoles.includes(notificationsUserRole);
}

export async function checkUserIsAllowedToStartSegments({
  userId,
  isMod,
  isBroadcaster,
}: Pick<ChatUser, "userId" | "isMod" | "isBroadcaster">) {
  return (
    isMod ||
    isBroadcaster ||
    (await checkUserIsAllowedToSendNotifications(userId))
  );
}

const userRoleCache = new Map<string, UserRoleCacheEntry>();
async function getRolesForUser(userId: string) {
  if (userRoleCache.has(userId)) {
    const cacheEntry = userRoleCache.get(userId);
    if (cacheEntry) {
      // if the cached entry is stale, refresh entry, update cache, return stale roles immediately
      if (cacheEntry.expiresAt <= Date.now()) {
        cacheEntry.isRefreshing = true;
        getNewUserRoleEntry(userId).then((newEntry: UserRoleCacheEntry) => {
          userRoleCache.set(userId, newEntry);
        });
      }

      return cacheEntry.roles;
    }
  }

  // if no cache entry, refresh entry, update cache, return roles
  const entry = await getNewUserRoleEntry(userId);
  userRoleCache.set(userId, entry);
  return entry.roles;
}

async function getNewUserRoleEntry(
  userId: string,
): Promise<UserRoleCacheEntry> {
  const roles = await getUserRoles(userId);
  const expiresAt = Date.now() + 60_000;
  return {
    roles,
    expiresAt,
    isRefreshing: false,
  };
}
