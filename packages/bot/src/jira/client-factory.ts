import { Version3Client } from "jira.js";

export class ConfiguredVersion3Client extends Version3Client {
  getConfig() {
    return this.config;
  }
}

export const createJiraClient = (
  host: string,
  email: string,
  apiToken: string
): Version3Client =>
  new ConfiguredVersion3Client({
    host,
    authentication: {
      basic: {
        email,
        apiToken,
      },
    },
  });

export const createJiraOAuthClient = (
  resourceId: string,
  accessToken: string
): Version3Client =>
  new ConfiguredVersion3Client({
    host: `https://api.atlassian.com/ex/jira/${resourceId}`,
    authentication: {
      oauth2: {
        accessToken,
      },
    },
  });
