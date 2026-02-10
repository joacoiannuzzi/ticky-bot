/**
 * Slack App Management
 * Handles app creation and startup
 */

import type { AppError } from "@bot/utils/errors";
import { createSlackError, getErrorMessage } from "@bot/utils/errors";
import { App } from "@slack/bolt";
import { ResultAsync } from "neverthrow";

interface SlackInstallation {
  botToken: string | null;
  botUserId: string | null;
}

/** Error thrown when Slack Bolt authorize callback fails (framework-required throw). */
class SlackAuthorizeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SlackAuthorizeError";
  }
}

interface SlackAppOptions {
  appToken?: string | undefined;
  signingSecret?: string | undefined;
  getInstallation: (teamId: string) => Promise<SlackInstallation | null>;
}

/**
 * Create a Slack App instance
 * Returns null if appToken or signingSecret are not provided
 */
export function createSlackApp({
  appToken,
  signingSecret,
  getInstallation,
}: SlackAppOptions): App | null {
  if (!(appToken && signingSecret)) {
    console.log(
      "⚠️  Slack app not configured: SLACK_APP_TOKEN or SLACK_SIGNING_SECRET not set"
    );
    return null;
  }

  return new App({
    appToken,
    signingSecret,
    socketMode: true,
    authorize: async ({ teamId }) => {
      if (!teamId) {
        throw new SlackAuthorizeError(
          "Missing Slack team ID for authorization"
        );
      }

      const installation = await getInstallation(teamId);
      if (installation?.botToken) {
        return {
          botToken: installation.botToken,
          ...(installation.botUserId
            ? { botUserId: installation.botUserId }
            : {}),
        };
      }

      throw new SlackAuthorizeError(
        "No Slack bot token configured for this workspace"
      );
    },
  });
}

/**
 * Start the Slack app with retry logic for connection issues
 */
export function startSlackApp(app: App): ResultAsync<void, AppError> {
  // Add error handler for socket mode connection issues
  // Note: Error handler must return Promise<void> per Slack Bolt API
  app.error((error) => {
    console.error("⚠️  Slack app error:", getErrorMessage(error));
    return Promise.resolve();
  });

  // Retry logic for Socket Mode connection issues
  const maxRetries = 3;
  const retryDelay = 2000; // 2 seconds

  const attemptStart = (attempt: number): ResultAsync<void, AppError> => {
    return ResultAsync.fromPromise(app.start(), (error) =>
      createSlackError("Failed to start Slack app", error)
    )
      .map(() => {
        console.log("⚡️ Slack bot is running!");
        return undefined;
      })
      .orElse((error) => {
        const message = getErrorMessage(error);

        // Check if it's the known Socket Mode state machine error
        if (
          message.includes("Unhandled event") &&
          message.includes("server explicit disconnect")
        ) {
          console.error(
            `⚠️  Slack connection attempt ${attempt}/${maxRetries} failed: Socket Mode state machine error`
          );

          if (attempt < maxRetries) {
            console.log(`   Retrying in ${retryDelay / 1000}s...`);
            return ResultAsync.fromPromise(
              new Promise((resolve) => setTimeout(resolve, retryDelay)),
              () => createSlackError("Retry delay failed", new Error("Timeout"))
            ).andThen(() => attemptStart(attempt + 1));
          }

          const slackError = createSlackError(
            "Failed to connect to Slack after multiple attempts. This is a known issue with Slack's Socket Mode. " +
              "Please check your SLACK_APP_TOKEN and try restarting the bot.",
            error
          );
          return ResultAsync.fromPromise(
            Promise.reject(slackError),
            () => slackError
          );
        }

        // For other errors, return immediately
        // error is already AppError from the error handler above
        return ResultAsync.fromPromise(Promise.reject(error), () => error);
      });
  };

  return attemptStart(1);
}

export function stopSlackApp(app: App): ResultAsync<void, AppError> {
  return ResultAsync.fromPromise(app.stop(), (error) =>
    createSlackError("Failed to stop Slack app", error)
  ).map(() => {
    console.log("🛑 Slack bot stopped!");
    return undefined;
  });
}
