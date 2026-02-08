import { createHmac, timingSafeEqual } from "node:crypto";
import { db, schema } from "@ticky-bot/db";
import { env } from "@ticky-bot/env/server";
import { and, eq } from "drizzle-orm";
import z from "zod";

const { member, organization } = schema;

const adminRoles = new Set(["admin", "owner"]);
const stateMaxAgeMs = 10 * 60 * 1000;

export interface SlackInstallState {
  organizationId: string;
  userId: string;
  issuedAt: number;
}

const slackInstallStateSchema = z.object({
  organizationId: z.string(),
  userId: z.string(),
  issuedAt: z.number(),
});

const slackInstallStateJsonSchema = z
  .string()
  .transform((value) => JSON.parse(value))
  .pipe(slackInstallStateSchema);

const encodeBase64Url = (value: string) =>
  Buffer.from(value).toString("base64url");

const decodeBase64Url = (value: string) =>
  Buffer.from(value, "base64url").toString("utf8");

export const createSlackInstallState = (payload: SlackInstallState): string => {
  const body = JSON.stringify(payload);
  const signature = createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(body)
    .digest("base64url");
  return `${encodeBase64Url(body)}.${signature}`;
};

export const verifySlackInstallState = (
  encodedState: string
): SlackInstallState | null => {
  const [encoded, signature] = encodedState.split(".");
  if (!(encoded && signature)) {
    return null;
  }

  const body = decodeBase64Url(encoded);
  const expected = createHmac("sha256", env.BETTER_AUTH_SECRET)
    .update(body)
    .digest("base64url");

  const signatureBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);

  if (signatureBuffer.length !== expectedBuffer.length) {
    return null;
  }

  if (!timingSafeEqual(signatureBuffer, expectedBuffer)) {
    return null;
  }

  const parsed = slackInstallStateJsonSchema.safeParse(body);
  if (!parsed.success) {
    return null;
  }

  const installState = parsed.data;
  if (Date.now() - installState.issuedAt > stateMaxAgeMs) {
    return null;
  }

  return installState;
};

export const verifyOrganizationAdmin = async (
  userId: string,
  organizationId: string
): Promise<boolean> => {
  const memberRecord = await db.query.member.findFirst({
    where: and(
      eq(member.userId, userId),
      eq(member.organizationId, organizationId)
    ),
  });

  if (!memberRecord) {
    return false;
  }

  return adminRoles.has(memberRecord.role);
};

export const findOrganizationBySlackTeamId = async (teamId: string) =>
  db.query.organization.findFirst({
    where: eq(organization.slackTeamId, teamId),
  });

export const updateOrganizationSlackInstall = async (params: {
  organizationId: string;
  slackTeamId: string;
  slackTeamName: string | null;
  slackBotToken: string;
  slackBotUserId: string | null;
}) => {
  const { encrypt } = await import("@ticky-bot/shared/crypto");
  return db
    .update(organization)
    .set({
      slackTeamId: params.slackTeamId,
      slackTeamName: params.slackTeamName,
      slackBotToken: encrypt(params.slackBotToken),
      slackBotUserId: params.slackBotUserId,
    })
    .where(eq(organization.id, params.organizationId));
};

export const clearOrganizationSlackInstall = async (organizationId: string) =>
  db
    .update(organization)
    .set({
      slackTeamId: null,
      slackTeamName: null,
      slackBotToken: null,
      slackBotUserId: null,
    })
    .where(eq(organization.id, organizationId));
