import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { auth } from "@ticky-bot/auth";

export const getActiveMember = createServerFn({ method: "GET" }).handler(
  async () => {
    const req = getRequest();
    const session = await auth.api.getSession({ headers: req.headers });
    if (!session?.session.activeOrganizationId) {
      return null;
    }
    const member = await auth.api.getActiveMember({
      headers: req.headers,
    });
    return member;
  }
);
