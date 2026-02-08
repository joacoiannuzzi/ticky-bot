// Callback types for bot management
type RestartBotCallback = () => Promise<void>;

export interface BotStatusResponse {
  running: boolean;
  restarting: boolean;
  slackConnected: boolean;
  jiraConnected: boolean;
  githubConnected: boolean;
  aiModel: string | null;
}

interface BotStatusFromPlugin {
  running: boolean;
  slackConnected: boolean;
  jiraConnected: boolean;
  githubConnected: boolean;
  aiModel: string | null;
}

type GetBotStatusCallback = () => BotStatusFromPlugin;

const state: {
  restart: RestartBotCallback | null;
  getStatus: GetBotStatusCallback | null;
  restarting: boolean;
} = {
  restart: null,
  getStatus: null,
  restarting: false,
};

export const registerBotRestartCallback = (
  callback: RestartBotCallback
): void => {
  console.log("📝 Bot restart callback registered");
  state.restart = callback;
};

export const registerBotStatusCallback = (
  callback: GetBotStatusCallback
): void => {
  console.log("📝 Bot status callback registered");
  state.getStatus = callback;
};

/**
 * Triggers a Slack restart in the background (fire-and-forget).
 * Returns immediately so API responses aren't blocked during restart.
 */
export const triggerBotRestart = (): void => {
  if (state.restarting) {
    console.log("⚠️  Bot restart already in progress, ignoring request");
    return;
  }
  if (!state.restart) {
    console.warn("⚠️  Bot restart callback not registered");
    return;
  }
  console.log("🔄 Starting bot restart...");
  state.restarting = true;
  state.restart().then(
    () => {
      console.log("✅ Bot restart completed");
      state.restarting = false;
    },
    (error) => {
      console.error("❌ Bot restart failed:", error);
      state.restarting = false;
    }
  );
};

export const getBotStatus = (): BotStatusResponse => {
  if (!state.getStatus) {
    console.warn("⚠️  getBotStatus called but status callback not registered");
  }
  const baseStatus: BotStatusFromPlugin = state.getStatus
    ? state.getStatus()
    : {
        running: false,
        slackConnected: false,
        jiraConnected: false,
        githubConnected: false,
        aiModel: null,
      };

  return {
    ...baseStatus,
    restarting: state.restarting,
  };
};
