import { TRPCError, initTRPC } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";

import { env } from "@/env";

import { type Context } from "@/server/trpc/context";
import { checkIsSuperUserSession, checkPermissions } from "@/server/utils/auth";
import timingSafeCompareString from "@/server/utils/timing-safe-compare-string";

import type { PermissionConfig } from "@/data/permissions";

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodIssues:
          error.code === "BAD_REQUEST" && error.cause instanceof ZodError
            ? error.cause.issues
            : null,
      },
    };
  },
});

export const router = t.router;

// Middleware to log mutations
const logMutations = t.middleware(async ({ path, type, next, ctx }) => {
  if (type === "mutation") {
    const session = await ctx.getSession();
    const user = session?.user
      ? `@${session.user.name ?? "unknown"} (${session.user.id})`
      : "Unauthenticated";

    console.log(
      `[${new Date().toISOString()}] tRPC MUTATION: ${user} invoked ${path}`,
    );
  }

  return next();
});

/**
 * Unprotected procedure
 **/
export const publicProcedure = t.procedure.use(logMutations);

/**
 * Reusable middleware to ensure
 * users are logged in
 */
const isAuthed = t.middleware(async ({ ctx, next }) => {
  const session = await ctx.getSession();
  if (!session || !session.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({
    ctx: {
      // infers the `session` as non-nullable
      session: { ...session, user: session.user },
    },
  });
});

export const createCheckPermissionMiddleware = (permission: PermissionConfig) =>
  isAuthed.unstable_pipe(async ({ ctx, next }) => {
    const hasPermissions = checkPermissions(permission, ctx.session.user);
    if (!hasPermissions) {
      throw new TRPCError({ code: "UNAUTHORIZED" });
    }

    return next({ ctx });
  });

/**
 * Protected procedure
 **/
export const protectedProcedure = t.procedure.use(logMutations).use(isAuthed);

/**
 * Reusable middleware to ensure
 * users are logged with superuser privileges
 */
const isAuthedSuperUser = t.middleware(async ({ ctx, next }) => {
  const session = await ctx.getSession();
  if (!session || !checkIsSuperUserSession(session)) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({
    ctx: {
      // infers the `session` as non-nullable
      session: { ...session, user: session.user },
    },
  });
});

/**
 * Protected procedure
 **/
export const superUserProcedure = t.procedure
  .use(logMutations)
  .use(isAuthedSuperUser);

/**
 * Reusable middleware to ensure
 * the request comes with a trusted shared key
 */
const isAuthedSharedKey = t.middleware(({ ctx, next }) => {
  if (env.TRPC_API_SHARED_KEY.length === 0) {
    console.log(
      `[${new Date().toISOString()}] A shared key trpc procedure was called but the shared key is not set. Set the TRPC_API_SHARED_KEY environment variable.`,
    );
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  const header = ctx.req.headers["authorization"];
  const [type, key] = header?.split(" ") ?? [];
  if (
    type !== "ApiKey" ||
    !key ||
    !env.TRPC_API_SHARED_KEY.some((sharedKey) =>
      timingSafeCompareString(sharedKey.key, key),
    )
  ) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx });
});

/**
 * Protected procedure
 **/
export const sharedKeyProcedure = t.procedure
  .use(logMutations)
  .use(isAuthedSharedKey);

/**
 * Reusable middleware to ensure
 * the request comes with the action API secret
 */
const isAuthedQueue = t.middleware(({ ctx, next }) => {
  const { authorization } = ctx.req.headers;
  if (
    authorization === undefined ||
    !timingSafeCompareString(authorization, `Bearer ${env.ACTION_API_SECRET}`)
  ) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({ ctx });
});

/**
 * Protected procedure
 **/
export const queueProcedure = t.procedure.use(logMutations).use(isAuthedQueue);
