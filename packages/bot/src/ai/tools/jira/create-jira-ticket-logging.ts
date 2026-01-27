export const logTicketCreation = (input: {
  readonly projectKey: string;
  readonly title: string;
  readonly type: string;
  readonly priority?: string | undefined;
  readonly components?: string[] | undefined;
}): void => {
  console.log("\n🎫 [createJiraTicket] Creating ticket...");
  console.log(`   Project: ${input.projectKey}`);
  console.log(`   Title: ${input.title}`);
  console.log(`   Type: ${input.type}`);
  console.log(`   Priority: ${input.priority}`);
  if (input.components && input.components.length > 0) {
    console.log(`   Components: ${input.components.join(", ")}`);
  }
};
