import { render } from "@react-email/render";
import type { ReactElement } from "react";
import { fromEmail, resend } from "./client";

interface SendEmailOptions {
  readonly to: string;
  readonly subject: string;
  readonly react: ReactElement;
}

/**
 * Send an email using Resend. If RESEND_API_KEY is not configured,
 * this function is a silent no-op.
 *
 * Uses fire-and-forget (void) pattern to prevent timing attacks
 * when called from auth hooks.
 */
export const sendEmail = async ({
  to,
  subject,
  react,
}: SendEmailOptions): Promise<void> => {
  if (!resend) {
    return;
  }

  const html = await render(react);

  const { data, error } = await resend.emails.send({
    from: fromEmail,
    to,
    subject,
    html,
  });

  if (error) {
    console.error({ error });
  }

  console.log({ data });
};
