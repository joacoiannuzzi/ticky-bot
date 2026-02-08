import { ORPCError, os } from "@orpc/server";

import type { Context } from "./context";

export {
  registerBotRestartCallback,
  registerBotStatusCallback,
} from "./routers/bot-restart.mutable";

export const o = os.$context<Context>();

export const publicProcedure = o;

const requireAuth = o.middleware(({ context, next }) => {
  if (!context.session?.user) {
    throw new ORPCError("UNAUTHORIZED");
  }
  return next({
    context: {
      session: context.session,
    },
  });
});

export const protectedProcedure = publicProcedure.use(requireAuth);

const requireAdmin = o.middleware(({ context, next }) => {
  const session = context.session;
  if (!session?.user) {
    throw new ORPCError("UNAUTHORIZED");
  }
  if (session.user.role !== "admin") {
    throw new ORPCError("FORBIDDEN", {
      message: "Admin access required",
    });
  }
  return next({
    context: {
      session,
    },
  });
});

export const adminProcedure = publicProcedure.use(requireAdmin);
