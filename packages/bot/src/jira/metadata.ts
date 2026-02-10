import {
  type AppError,
  createJiraError,
  getErrorMessage,
  isAppError,
  toDetailedMessage,
} from "@bot/utils/errors";
import type { Version3Client } from "jira.js";
import { err, ok, Result, ResultAsync } from "neverthrow";
import type { z } from "zod";
import { ConfiguredVersion3Client } from "./client-factory";
import type { FieldInfo } from "./metadata-fields";
import { parseIssueTypeFields } from "./metadata-fields";
import {
  jiraCreateMetadataSchema,
  jiraIssueSearchSchema,
  jiraIssueTypesArraySchema,
} from "./schemas";

type IssueSearchResponse = z.infer<typeof jiraIssueSearchSchema>;

export const fetchAvailableProjects = (
  client: Version3Client
): ResultAsync<
  readonly { key: string; name: string; description?: string }[],
  AppError
> =>
  ResultAsync.fromPromise(
    client.projects.searchProjects({
      expand: "description",
      maxResults: 50,
    }),
    (error) => createJiraError("Failed to fetch projects from Jira API", error)
  ).andThen((response) => {
    console.log(
      "   Debug: Jira API response:",
      JSON.stringify(response, null, 2)
    );

    if (!response.values || response.values.length === 0) {
      console.warn("   ⚠️  No projects found in Jira response");
      console.warn(
        "   ℹ️  Check that your Jira API token has permission to view projects"
      );
      console.warn(
        "   ℹ️  Verify the token at: https://id.atlassian.com/manage-profile/security/api-tokens"
      );
      const error = createJiraError(
        "No Jira projects found. Check that your API token has 'Browse Projects' permission and that you have access to at least one project."
      );
      return ResultAsync.fromPromise(Promise.reject(error), () => error);
    }

    const projects = response.values.map((project) => ({
      key: project.key || "",
      name: project.name || "",
      ...(project.description && { description: project.description }),
    }));

    console.log(
      `   Found ${projects.length} projects: ${projects
        .map((p) => p.key)
        .join(", ")}`
    );

    return ok(projects);
  });

export const fetchAvailableIssueTypes = (
  client: Version3Client,
  projectKey: string
): ResultAsync<readonly string[], never> =>
  ResultAsync.fromPromise(
    client.projects.getProject({
      projectIdOrKey: projectKey,
    }),
    (error) =>
      createJiraError(`Failed to get project details for ${projectKey}`, error)
  )
    .andThen((project) =>
      ResultAsync.fromPromise(
        client.issueTypes.getIssueTypesForProject({
          projectId: Number(project.id),
        }),
        (error) =>
          createJiraError(
            `Failed to get issue types for project ${project.id}`,
            error
          )
      )
    )
    .andThen((issueTypesResponse) => {
      const parseResult =
        jiraIssueTypesArraySchema.safeParse(issueTypesResponse);
      if (!parseResult.success) {
        console.error("   ⚠️  Failed to parse issue types:", parseResult.error);
        const error = createJiraError(
          "Invalid issue types response from Jira API",
          parseResult.error
        );
        return ResultAsync.fromPromise(Promise.reject(error), () => error);
      }

      const availableTypes = parseResult.data
        .filter((type) => !type.subtask)
        .map((type) => type.name);

      console.log(`   Available: ${availableTypes.join(", ")}`);

      return ok(availableTypes);
    })
    .orElse((error) => {
      console.error(
        "   ⚠️  Failed to fetch issue types:",
        getErrorMessage(error)
      );
      const fallbackTypes = ["Task", "Bug", "Story", "Epic"];
      console.log(`   Using fallback: ${fallbackTypes.join(", ")}`);
      return ok(fallbackTypes);
    });

export const fetchAvailableComponents = (
  client: Version3Client,
  projectKey: string
): ResultAsync<readonly { id: string; name: string }[], never> =>
  ResultAsync.fromPromise(
    client.projectComponents.getProjectComponents({
      projectIdOrKey: projectKey,
    }),
    (error) =>
      createJiraError(
        `Failed to fetch project components for ${projectKey}`,
        error
      )
  )
    .andThen((components) => {
      const componentList = components.map((c) => ({
        id: c.id || "",
        name: c.name || "",
      }));

      if (componentList.length > 0) {
        console.log(
          `   Available components: ${componentList
            .map((c) => c.name)
            .join(", ")}`
        );
      } else {
        console.log("   No components defined for this project");
      }

      return ok(componentList);
    })
    .orElse((error) => {
      console.error(
        "   ⚠️  Failed to fetch components:",
        getErrorMessage(error)
      );
      return ok([]);
    });

export const fetchProjectEpics = (
  client: Version3Client,
  projectKey: string
): ResultAsync<readonly { key: string; summary: string }[], AppError> => {
  const jql = `project = ${projectKey} AND issuetype = Epic ORDER BY updated DESC`;
  const fallbackDetails = (error: unknown) =>
    isAppError(error) ? toDetailedMessage(error) : getErrorMessage(error);

  const responseToEpics = (response: unknown) => {
    const parseResult = jiraIssueSearchSchema.safeParse(response);
    if (!parseResult.success) {
      console.error("   ⚠️  Failed to parse epic search response", {
        error: parseResult.error,
      });
      return ok([]);
    }

    const responseData: IssueSearchResponse = parseResult.data;
    const epics = responseData.issues
      .filter(
        (issue: IssueSearchResponse["issues"][number]) =>
          issue.fields?.issuetype?.name?.toLowerCase() === "epic"
      )
      .map((issue: IssueSearchResponse["issues"][number]) => ({
        key: issue.key,
        summary: issue.fields?.summary ?? "Untitled epic",
      }));

    if (epics.length > 0) {
      console.log(
        `   Available epics: ${epics.map((epic: { key: string }) => epic.key).join(", ")}`
      );
    } else {
      console.log("   No epics found for this project");
    }

    return ok(epics);
  };

  if (!(client instanceof ConfiguredVersion3Client)) {
    const error = createJiraError(
      "Failed to fetch epics: Jira client configuration unavailable"
    );
    return ResultAsync.fromPromise(Promise.reject(error), () => error);
  }

  const config = client.getConfig();
  const authConfig = config.authentication;
  const authHeader = (() => {
    if (!authConfig) {
      return undefined;
    }

    if ("basic" in authConfig) {
      return `Basic ${Buffer.from(
        `${authConfig.basic.email}:${authConfig.basic.apiToken}`
      ).toString("base64")}`;
    }

    if ("oauth2" in authConfig) {
      return `Bearer ${authConfig.oauth2.accessToken}`;
    }

    return undefined;
  })();

  if (!authHeader) {
    const error = createJiraError(
      "Failed to fetch epics: Jira client auth configuration missing"
    );
    return ResultAsync.fromPromise(Promise.reject(error), () => error);
  }

  const parseBody = (bodyText: string): unknown =>
    bodyText
      ? Result.fromThrowable(
          (): unknown => JSON.parse(bodyText),
          () => undefined
        )().unwrapOr({ raw: bodyText })
      : {};

  const doFetch = async (): Promise<{
    response: Response;
    bodyText: string;
  }> => {
    const response = await fetch(`${config.host}/rest/api/3/search/jql`, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        jql,
        maxResults: 50,
        fields: ["summary", "issuetype"],
      }),
    });

    const bodyText = await response.text();
    return { response, bodyText };
  };

  return ResultAsync.fromPromise(doFetch(), (error) =>
    createJiraError(`Failed to fetch epics for ${projectKey}`, error)
  )
    .andThen(({ response, bodyText }) => {
      const parsedBody = parseBody(bodyText);
      if (!response.ok) {
        return err(
          createJiraError(
            `Failed to fetch epics for ${projectKey}: ${response.status} ${response.statusText}`,
            new Error(bodyText),
            { statusCode: response.status }
          )
        );
      }
      return ok(parsedBody);
    })
    .andThen(responseToEpics)
    .orElse((error) => {
      console.error("   ⚠️  Failed to fetch epics:", fallbackDetails(error));
      return ok([]);
    });
};

export interface ProjectMetadata {
  readonly projectKey: string;
  readonly projectName: string;
  readonly issueTypes: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
    readonly requiredFields: readonly FieldInfo[];
    readonly optionalFields: readonly FieldInfo[];
  }>;
  readonly components: ReadonlyArray<{
    readonly id: string;
    readonly name: string;
  }>;
  readonly epics: ReadonlyArray<{
    readonly key: string;
    readonly summary: string;
  }>;
}

export const fetchProjectMetadata = (
  client: Version3Client,
  projectKey: string
): ResultAsync<ProjectMetadata, AppError> => {
  console.log(`📋 Fetching metadata for project: ${projectKey}`);

  return ResultAsync.combine([
    ResultAsync.fromPromise(
      client.issues.getCreateIssueMeta({
        projectKeys: [projectKey],
        expand: "projects.issuetypes.fields",
      }),
      (error) =>
        createJiraError(
          `Failed to fetch create metadata for ${projectKey}`,
          error
        )
    ),
    fetchAvailableComponents(client, projectKey),
    fetchProjectEpics(client, projectKey),
  ]).andThen(([metadata, components, epics]) => {
    const parseResult = jiraCreateMetadataSchema.safeParse(metadata);
    if (!parseResult.success) {
      console.error(
        "   ⚠️  Failed to parse create metadata:",
        parseResult.error
      );
      const error = createJiraError(
        "Invalid create metadata response from Jira API",
        parseResult.error
      );
      return ResultAsync.fromPromise(Promise.reject(error), () => error);
    }

    const projectData = parseResult.data.projects.find(
      (p) => p.key === projectKey
    );
    if (!projectData) {
      const error = createJiraError(
        `Project ${projectKey} not found in metadata`
      );
      return ResultAsync.fromPromise(Promise.reject(error), () => error);
    }

    const issueTypes = projectData.issuetypes
      .filter((issueType) => !issueType.subtask)
      .map((issueType) => {
        const fields = issueType.fields || {};

        if (issueType.name === "Bug") {
          console.log(
            "   🔍 Raw Bug fields from Jira API:",
            Object.keys(fields)
          );
          if ("versions" in fields) {
            console.log("   ✅ 'versions' field found:", fields.versions);
          } else {
            console.log("   ❌ 'versions' field NOT found in API response");
          }
        }

        const { requiredFields, optionalFields } = parseIssueTypeFields(fields);

        return {
          id: issueType.id,
          name: issueType.name,
          requiredFields,
          optionalFields,
        };
      });

    const result: ProjectMetadata = {
      projectKey: projectData.key,
      projectName: projectData.name,
      issueTypes,
      components,
      epics,
    };

    console.log(`   ✅ Found ${issueTypes.length} issue types`);
    const issueTypeLines = issueTypes.map(
      (issueType) =>
        `      - ${issueType.name}: ${issueType.requiredFields.length} required fields, ${issueType.optionalFields.length} optional`
    );
    if (issueTypeLines.length > 0) {
      console.log(issueTypeLines.join("\n"));
    }

    return ok(result);
  });
};
