import type { SlackThread } from "@bot/types";
import { formatThreadMessages } from "./prompts";

export const createAgentContext = (thread: SlackThread) => {
  const filesReadState = { count: 0 };

  const handleFilesRead = (count: number) => {
    filesReadState.count += count;
  };

  const getFilesReadCount = () => filesReadState.count;

  return {
    conversation: formatThreadMessages(thread),
    handleFilesRead,
    getFilesReadCount,
    minimumFilesRead: 3,
    requestPermalink: thread.requestPermalink ?? "Unavailable",
  };
};
