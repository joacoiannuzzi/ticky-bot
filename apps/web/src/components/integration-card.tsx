import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { Key, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import { useState } from "react";
import { toast } from "sonner";
import z from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import type { DetailItem } from "@/utils/config-helpers";
import { client, orpc, queryClient } from "@/utils/orpc";

type ApiKeyProvider = "jira" | "github" | "slack";
type ApiKeySource = "database" | "env" | "none";

interface IntegrationCardProps {
  title: string;
  description: string;
  icon: ReactNode;
  provider: ApiKeyProvider;
  organizationId: string;
  // OAuth props
  oauthEnabled?: boolean;
  oauthConnected: boolean;
  oauthDetails: DetailItem[];
  oauthButtonIcon: ReactNode;
  oauthButtonLabel: string;
  isOAuthLoading: boolean;
  isOAuthConnecting: boolean;
  isOAuthDisconnecting: boolean;
  onOAuthConnect: () => Promise<void>;
  onOAuthDisconnect: () => Promise<void>;
  oauthSecondaryAction?: ReactNode;
  // API Key props
  apiKeyConfigured: boolean;
  apiKeySource?: ApiKeySource;
  onApiKeyUpdate: () => void;
  // Additional content (e.g., repository access for GitHub)
  children?: ReactNode;
}

type ConnectionMethod = "oauth" | "apiKey" | "envKey" | "none";

function getConnectionMethod(
  oauthConnected: boolean,
  apiKeyConfigured: boolean,
  apiKeySource: ApiKeySource
): ConnectionMethod {
  if (oauthConnected) {
    return "oauth";
  }
  if (apiKeyConfigured && apiKeySource === "env") {
    return "envKey";
  }
  if (apiKeyConfigured) {
    return "apiKey";
  }
  return "none";
}

function getStatusBadge(
  method: ConnectionMethod,
  isLoading: boolean
): { text: string; variant: "secondary" | "outline" } {
  if (isLoading) {
    return { text: "Checking...", variant: "outline" };
  }
  if (method === "oauth") {
    return { text: "Connected via OAuth", variant: "secondary" };
  }
  if (method === "envKey") {
    return { text: "Configured via .env", variant: "secondary" };
  }
  if (method === "apiKey") {
    return { text: "Connected via API Key", variant: "secondary" };
  }
  return { text: "Not connected", variant: "outline" };
}

// API Key Form Components
function JiraApiKeyForm({
  organizationId,
  onSuccess,
}: {
  organizationId: string;
  onSuccess: () => void;
}) {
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

function GitHubApiKeyForm({
  organizationId,
  onSuccess,
}: {
  organizationId: string;
  onSuccess: () => void;
}) {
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

function SlackApiKeyForm({
  organizationId,
  onSuccess,
}: {
  organizationId: string;
  onSuccess: () => void;
}) {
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

const providerFormConfig: Record<
  ApiKeyProvider,
  {
    dialogTitle: string;
    dialogDescription: string;
  }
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

function ApiKeyFormDialog({
  provider,
  organizationId,
  configured,
  disabled,
  onSuccess,
}: {
  provider: ApiKeyProvider;
  organizationId: string;
  configured: boolean;
  disabled: boolean;
  onSuccess: () => void;
}) {
  const [open, setOpen] = useState(false);
  const config = providerFormConfig[provider];

  const handleSuccess = () => {
    setOpen(false);
    onSuccess();
  };

  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger asChild>
        <Button disabled={disabled} size="sm" variant="outline">
          <Key className="mr-2 h-4 w-4" />
          {configured ? "Update API Key" : "Use API Key"}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{config.dialogTitle}</DialogTitle>
          <DialogDescription>{config.dialogDescription}</DialogDescription>
        </DialogHeader>
        {provider === "jira" && (
          <JiraApiKeyForm
            onSuccess={handleSuccess}
            organizationId={organizationId}
          />
        )}
        {provider === "github" && (
          <GitHubApiKeyForm
            onSuccess={handleSuccess}
            organizationId={organizationId}
          />
        )}
        {provider === "slack" && (
          <SlackApiKeyForm
            onSuccess={handleSuccess}
            organizationId={organizationId}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ApiKeySection({
  provider,
  organizationId,
  apiKeyConfigured,
  isEnvConfigured,
  oauthConnected,
  onApiKeyUpdate,
}: {
  provider: ApiKeyProvider;
  organizationId: string;
  apiKeyConfigured: boolean;
  isEnvConfigured: boolean;
  oauthConnected: boolean;
  onApiKeyUpdate: () => void;
}) {
  const deleteMutation = useMutation({
    mutationFn: () =>
      client.organization.deleteApiKey({
        organizationId,
        provider,
      }),
    onSuccess: () => {
      toast.success("API key removed");
      queryClient.invalidateQueries({
        queryKey: orpc.organization.getApiKeys.queryOptions({
          input: { organizationId },
        }).queryKey,
      });
      onApiKeyUpdate();
    },
    onError: (error) => {
      toast.error(`Failed to remove API key: ${error.message}`);
    },
  });

  const handleApiKeySuccess = () => {
    queryClient.invalidateQueries({
      queryKey: orpc.organization.getApiKeys.queryOptions({
        input: { organizationId },
      }).queryKey,
    });
    onApiKeyUpdate();
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <h4 className="font-medium text-sm">API Key</h4>
        {apiKeyConfigured && (
          <Badge className="text-xs" variant="secondary">
            {isEnvConfigured ? "From .env" : "Active"}
          </Badge>
        )}
      </div>

      {isEnvConfigured ? (
        <p className="text-muted-foreground text-xs">
          Configured via environment variables. To change, update your .env file
          or set an API key below to override.
        </p>
      ) : (
        <>
          <div className="flex items-center gap-2">
            <ApiKeyFormDialog
              configured={apiKeyConfigured}
              disabled={oauthConnected}
              onSuccess={handleApiKeySuccess}
              organizationId={organizationId}
              provider={provider}
            />
            {apiKeyConfigured && (
              <Button
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate()}
                size="sm"
                variant="destructive"
              >
                <Trash2 className="h-4 w-4" />
                <span className="ml-2">Remove</span>
              </Button>
            )}
          </div>

          {oauthConnected && !apiKeyConfigured && (
            <p className="text-muted-foreground text-xs">
              Disconnect OAuth above to use an API key instead.
            </p>
          )}
          {!(oauthConnected || apiKeyConfigured) && (
            <p className="text-muted-foreground text-xs">
              Use an API key for more control over permissions.
            </p>
          )}
        </>
      )}
    </div>
  );
}

export function IntegrationCard({
  title,
  description,
  icon,
  provider,
  organizationId,
  oauthEnabled = true,
  oauthConnected,
  oauthDetails,
  oauthButtonIcon,
  oauthButtonLabel,
  isOAuthLoading,
  isOAuthConnecting,
  isOAuthDisconnecting,
  onOAuthConnect,
  onOAuthDisconnect,
  oauthSecondaryAction,
  apiKeyConfigured,
  apiKeySource = "none",
  onApiKeyUpdate,
  children,
}: IntegrationCardProps) {
  const connectionMethod = getConnectionMethod(
    oauthConnected,
    apiKeyConfigured,
    apiKeySource
  );
  const isEnvConfigured = apiKeySource === "env";
  const statusBadge = getStatusBadge(connectionMethod, isOAuthLoading);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            {icon}
            <CardTitle>{title}</CardTitle>
          </div>
          <Badge variant={statusBadge.variant}>{statusBadge.text}</Badge>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* OAuth Section */}
        {(oauthEnabled || oauthConnected || oauthSecondaryAction) && (
          <>
            <div className="space-y-3">
              {(oauthEnabled || oauthConnected) && (
                <>
                  <div className="flex items-center gap-2">
                    <h4 className="font-medium text-sm">OAuth Connection</h4>
                    {oauthConnected && (
                      <Badge className="text-xs" variant="secondary">
                        Active
                      </Badge>
                    )}
                  </div>

                  {oauthConnected && oauthDetails.length > 0 && (
                    <div className="space-y-1 text-muted-foreground text-xs">
                      {oauthDetails.map((detail) => (
                        <p key={detail.label}>
                          {detail.label}: {detail.value}
                        </p>
                      ))}
                    </div>
                  )}
                </>
              )}

              <div className="flex flex-col gap-2 sm:flex-row">
                {oauthEnabled && (
                  <>
                    <Button
                      disabled={
                        isOAuthConnecting || apiKeyConfigured || oauthConnected
                      }
                      onClick={onOAuthConnect}
                      variant="outline"
                    >
                      {oauthButtonIcon}
                      <span className="ml-2">
                        {isOAuthConnecting ? "Connecting..." : oauthButtonLabel}
                      </span>
                    </Button>
                    {oauthConnected && (
                      <Button
                        disabled={isOAuthDisconnecting}
                        onClick={onOAuthDisconnect}
                        variant="destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span className="ml-2">
                          {isOAuthDisconnecting
                            ? "Disconnecting..."
                            : "Disconnect"}
                        </span>
                      </Button>
                    )}
                  </>
                )}
                {oauthSecondaryAction}
              </div>

              {oauthEnabled && apiKeyConfigured && !oauthConnected && (
                <p className="text-muted-foreground text-xs">
                  Remove the API key below to use OAuth instead.
                </p>
              )}
              {oauthEnabled && !(apiKeyConfigured || oauthConnected) && (
                <p className="text-muted-foreground text-xs">
                  We redirect you to {title} to complete the connection.
                </p>
              )}
            </div>

            <Separator />
          </>
        )}

        {/* API Key Section */}
        <ApiKeySection
          apiKeyConfigured={apiKeyConfigured}
          isEnvConfigured={isEnvConfigured}
          oauthConnected={oauthConnected}
          onApiKeyUpdate={onApiKeyUpdate}
          organizationId={organizationId}
          provider={provider}
        />

        {/* Additional content (e.g., repository access for GitHub) */}
        {children && (
          <>
            <Separator />
            {children}
          </>
        )}
      </CardContent>
    </Card>
  );
}
