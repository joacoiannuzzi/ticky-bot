import { env } from "@ticky-bot/env/server";
import { Resend } from "resend";

export const isEmailEnabled: boolean = typeof env.RESEND_API_KEY === "string";

export const fromEmail: string = env.RESEND_FROM_EMAIL ?? "noreply@example.com";

export const resend: Resend | null = isEmailEnabled
  ? new Resend(env.RESEND_API_KEY)
  : null;
