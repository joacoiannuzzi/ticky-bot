import type { RouterClient } from "@orpc/server";

import { protectedProcedure, publicProcedure } from "../index";
import { adminRouter } from "./admin";
import { agentSessionsRouter } from "./agent-sessions";
import { botInstallerRouter } from "./bot-installer";
import { organizationRouter } from "./organization";
import { todoRouter } from "./todo";

export const appRouter = {
  healthCheck: publicProcedure.handler(() => {
    return "OK";
  }),
  privateData: protectedProcedure.handler(({ context }) => {
    return {
      message: "This is private",
      user: context.session?.user,
    };
  }),
  todo: todoRouter,
  organization: organizationRouter,
  botInstaller: botInstallerRouter,
  admin: adminRouter,
  agentSessions: agentSessionsRouter,
};
export type AppRouter = typeof appRouter;
export type AppRouterClient = RouterClient<typeof appRouter>;
