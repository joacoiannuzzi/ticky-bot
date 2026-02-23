import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { db, schema } from "@ticky-bot/db";
import { eq } from "drizzle-orm";

export const getInvitationEmail = createServerFn({ method: "GET" }).handler(
  async () => {
    const url = new URL(getRequest().url);
    const invitationId = url.searchParams.get("invitationId");
    if (!invitationId) {
      return null;
    }
    const invitation = await db.query.invitation.findFirst({
      where: eq(schema.invitation.id, invitationId),
    });
    return invitation?.email ?? null;
  }
);
