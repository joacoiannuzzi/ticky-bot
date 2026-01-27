/**
 * Agent Tracker
 * Manages running agents and their abort controllers for cancellation
 */

const runningAgents = new Map<string, AbortController>();

/**
 * Create and register an abort controller for an agent
 * @param threadTs The thread timestamp that identifies the agent
 * @returns The AbortController for the agent
 */
export function registerAgent(threadTs: string): AbortController {
  // Cancel any existing agent for this thread
  cancelAgent(threadTs);

  const controller = new AbortController();
  runningAgents.set(threadTs, controller);
  return controller;
}

/**
 * Cancel a running agent by thread timestamp
 * @param threadTs The thread timestamp that identifies the agent
 * @returns true if an agent was cancelled, false if no agent was running
 */
export function cancelAgent(threadTs: string): boolean {
  const controller = runningAgents.get(threadTs);
  if (!controller) {
    return false;
  }

  controller.abort();
  runningAgents.delete(threadTs);
  return true;
}

/**
 * Remove an agent from tracking (call when agent completes normally)
 * @param threadTs The thread timestamp that identifies the agent
 */
export function unregisterAgent(threadTs: string): void {
  runningAgents.delete(threadTs);
}

/**
 * Check if an agent is running for a thread
 * @param threadTs The thread timestamp that identifies the agent
 */
export function isAgentRunning(threadTs: string): boolean {
  return runningAgents.has(threadTs);
}
