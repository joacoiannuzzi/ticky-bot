import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { auth } from "@ticky-bot/auth";

export const listAdminUsers = createServerFn({ method: "GET" }).handler(
  async () => {
    const req = getRequest();
    return await auth.api.listUsers({
      headers: req.headers,
      query: {
        limit: 200,
        sortBy: "createdAt",
        sortDirection: "desc",
      },
    });
  }
);
