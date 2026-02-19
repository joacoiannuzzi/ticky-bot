import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import z from "zod";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { client } from "@/utils/orpc";

export type ApiKeyProvider = "jira" | "github" | "slack";

interface ApiKeyFormProps {
  readonly organizationId: string;
  readonly onSuccess: () => void;
}

export const providerFormConfig: Readonly<
  Record<
    ApiKeyProvider,
    {
      readonly dialogTitle: string;
      readonly dialogDescription: string;
    }
  >
> = {
  jira: {
    dialogTitle: "Configure Jira API Key",
    dialogDescription:
      "Enter your Jira API credentials. You can generate an API token from your Atlassian account settings.",
  },
  github: {
    dialogTitle: "Configure GitHub Personal Access Token",
    dialogDescription:
      "Enter a GitHub Personal Access Token. Generate one from GitHub Developer Settings with repo scope.",
  },
  slack: {
    dialogTitle: "Configure Slack App Credentials",
    dialogDescription:
      "Enter your Slack app credentials. The Bot Token is required, while App Token and Signing Secret are optional but recommended for full functionality.",
  },
};

export function JiraApiKeyForm({ organizationId, onSuccess }: ApiKeyFormProps) {
  const mutation = useMutation({
    mutationFn: (value: { host: string; email: string; apiKey: string }) =>
      client.organization.setApiKey({
        organizationId,
        apiKey: {
          provider: "jira",
          host: value.host,
          email: value.email,
          apiKey: value.apiKey,
        },
      }),
    onSuccess: () => {
      toast.success("Jira API key saved successfully");
      onSuccess();
    },
    onError: (error) => {
      toast.error(`Failed to save API key: ${error.message}`);
    },
  });

  const form = useForm({
    defaultValues: {
      host: "",
      email: "",
      apiKey: "",
    },
    onSubmit: async ({ value }) => {
      // Error already handled by onError callback, catch to prevent unhandled rejection
      await mutation.mutateAsync(value).catch(() => undefined);
    },
    validators: {
      onSubmit: z.object({
        host: z.string().url("Please enter a valid Jira URL"),
        email: z.string().email("Please enter a valid email address"),
        apiKey: z.string().min(1, "API token is required"),
      }),
    },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
    >
      <form.Field name="host">
        {(field) => (
          <div className="space-y-2">
            <Label htmlFor={field.name}>Jira Host URL</Label>
            <Input
              id={field.name}
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              placeholder="https://your-company.atlassian.net"
              value={field.state.value}
            />
            {field.state.meta.errors.map((error) => (
              <p className="text-destructive text-sm" key={error?.message}>
                {error?.message}
              </p>
            ))}
          </div>
        )}
      </form.Field>

      <form.Field name="email">
        {(field) => (
          <div className="space-y-2">
            <Label htmlFor={field.name}>Atlassian Account Email</Label>
            <Input
              id={field.name}
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              placeholder="your-email@company.com"
              type="email"
              value={field.state.value}
            />
            <p className="text-muted-foreground text-xs">
              The email associated with your Atlassian account
            </p>
            {field.state.meta.errors.map((error) => (
              <p className="text-destructive text-sm" key={error?.message}>
                {error?.message}
              </p>
            ))}
          </div>
        )}
      </form.Field>

      <form.Field name="apiKey">
        {(field) => (
          <div className="space-y-2">
            <Label htmlFor={field.name}>API Token</Label>
            <Input
              id={field.name}
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              placeholder="Your Jira API token"
              type="password"
              value={field.state.value}
            />
            {field.state.meta.errors.map((error) => (
              <p className="text-destructive text-sm" key={error?.message}>
                {error?.message}
              </p>
            ))}
          </div>
        )}
      </form.Field>

      <form.Subscribe>
        {(state) => (
          <DialogFooter>
            <Button
              className="w-full"
              disabled={!state.canSubmit || state.isSubmitting}
              type="submit"
            >
              {state.isSubmitting ? "Validating..." : "Save API Key"}
            </Button>
          </DialogFooter>
        )}
      </form.Subscribe>
    </form>
  );
}

export function GitHubApiKeyForm({
  organizationId,
  onSuccess,
}: ApiKeyFormProps) {
  const mutation = useMutation({
    mutationFn: (value: { apiKey: string }) =>
      client.organization.setApiKey({
        organizationId,
        apiKey: {
          provider: "github",
          apiKey: value.apiKey,
        },
      }),
    onSuccess: () => {
      toast.success("GitHub API key saved successfully");
      onSuccess();
    },
    onError: (error) => {
      toast.error(`Failed to save API key: ${error.message}`);
    },
  });

  const form = useForm({
    defaultValues: {
      apiKey: "",
    },
    onSubmit: async ({ value }) => {
      // Error already handled by onError callback, catch to prevent unhandled rejection
      await mutation.mutateAsync(value).catch(() => undefined);
    },
    validators: {
      onSubmit: z.object({
        apiKey: z.string().min(1, "Personal Access Token is required"),
      }),
    },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
    >
      <form.Field name="apiKey">
        {(field) => (
          <div className="space-y-2">
            <Label htmlFor={field.name}>Personal Access Token</Label>
            <Input
              id={field.name}
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
              type="password"
              value={field.state.value}
            />
            <p className="text-muted-foreground text-xs">
              Your GitHub username will be auto-detected from your account
            </p>
            {field.state.meta.errors.map((error) => (
              <p className="text-destructive text-sm" key={error?.message}>
                {error?.message}
              </p>
            ))}
          </div>
        )}
      </form.Field>

      <form.Subscribe>
        {(state) => (
          <DialogFooter>
            <Button
              className="w-full"
              disabled={!state.canSubmit || state.isSubmitting}
              type="submit"
            >
              {state.isSubmitting ? "Validating..." : "Save API Key"}
            </Button>
          </DialogFooter>
        )}
      </form.Subscribe>
    </form>
  );
}

export function SlackApiKeyForm({
  organizationId,
  onSuccess,
}: ApiKeyFormProps) {
  const mutation = useMutation({
    mutationFn: (value: { botToken: string }) =>
      client.organization.setApiKey({
        organizationId,
        apiKey: {
          provider: "slack",
          botToken: value.botToken,
        },
      }),
    onSuccess: () => {
      toast.success("Slack credentials saved successfully");
      onSuccess();
    },
    onError: (error) => {
      toast.error(`Failed to save credentials: ${error.message}`);
    },
  });

  const form = useForm({
    defaultValues: {
      botToken: "",
    },
    onSubmit: async ({ value }) => {
      // Error already handled by onError callback, catch to prevent unhandled rejection
      await mutation.mutateAsync(value).catch(() => undefined);
    },
    validators: {
      onSubmit: z.object({
        botToken: z.string().min(1, "Bot token is required"),
      }),
    },
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
    >
      <form.Field name="botToken">
        {(field) => (
          <div className="space-y-2">
            <Label htmlFor={field.name}>Bot Token</Label>
            <Input
              id={field.name}
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              placeholder="xoxb-xxxxxxxxxxxx-xxxxxxxxxxxx"
              type="password"
              value={field.state.value}
            />
            <p className="text-muted-foreground text-xs">
              Found in OAuth & Permissions. Workspace info will be
              auto-detected.
            </p>
            {field.state.meta.errors.map((error) => (
              <p className="text-destructive text-sm" key={error?.message}>
                {error?.message}
              </p>
            ))}
          </div>
        )}
      </form.Field>

      <form.Subscribe>
        {(state) => (
          <DialogFooter>
            <Button
              className="w-full"
              disabled={!state.canSubmit || state.isSubmitting}
              type="submit"
            >
              {state.isSubmitting ? "Validating..." : "Save Slack Credentials"}
            </Button>
          </DialogFooter>
        )}
      </form.Subscribe>
    </form>
  );
}
