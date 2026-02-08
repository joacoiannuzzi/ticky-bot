import type { SlackThread } from "@bot/types";
import { formatThreadMessages } from "./prompts";

export const createAgentContext = (thread: SlackThread) => {
  const filesReadCountRef = { current: 0 };

  const handleFilesRead = (count: number) => {
    filesReadCountRef.current += count;
  };

  const getFilesReadCount = () => filesReadCountRef.current;

  return {
    conversation: formatThreadMessages(thread),
    handleFilesRead,
    getFilesReadCount,
    minimumFilesRead: 3,
    requestPermalink: thread.requestPermalink ?? "Unavailable",
  };
};
