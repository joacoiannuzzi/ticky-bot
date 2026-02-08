import type { BotContext, BotStatus } from "@ticky-bot/bot";

// Mutable state for the current bot instance
interface BotManager {
  bot: BotContext | null;
}

export const botManager: BotManager = {
  bot: null,
};

export const setBotInstance = (bot: BotContext): void => {
  botManager.bot = bot;
};

export const restartSlack = async (): Promise<void> => {
  if (!botManager.bot) {
    const msg = "Cannot restart Slack: bot not initialized";
    console.warn("⚠️ ", msg);
    throw new Error(msg);
  }
  console.log("🔄 Calling bot.restartSlack()...");
  await botManager.bot.restartSlack();
  console.log("✅ bot.restartSlack() completed");
};

export const getBotStatus = (): BotStatus => {
  const bot = botManager.bot;
  if (!bot) {
    return {
      running: false,
      slackConnected: false,
      jiraConnected: false,
      githubConnected: false,
      aiModel: null,
    };
  }

  return bot.getStatus();
};
