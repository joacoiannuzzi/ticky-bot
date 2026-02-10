import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import {
  AlertTriangle,
  Bot,
  Key,
  Play,
  RefreshCw,
  Settings2,
  Shield,
  Slack,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getUserSession } from "@/functions/get-user-session";
import { client, orpc, queryClient } from "@/utils/orpc";

export const Route = createFileRoute("/_authenticated/_sidebar/admin/settings")(
  {
    beforeLoad: async () => {
      const session = await getUserSession();
      if (session?.user?.role !== "admin") {
        throw redirect({ to: "/" });
      }
    },
    component: AdminSettingsPage,
  }
);

// ============================================================================
// Slack Settings Form
// ============================================================================

function SlackAppSettingsForm({ onSuccess }: { onSuccess: () => void }) {
  const mutation = useMutation({
    mutationFn: (value: { appToken: string; signingSecret: string }) =>
      client.admin.setSlackAppSettings({
        ...(value.appToken ? { appToken: value.appToken } : {}),
        ...(value.signingSecret ? { signingSecret: value.signingSecret } : {}),
      }),
    onSuccess: () => {
      toast.success("Slack app settings saved successfully");
      onSuccess();
    },
    onError: (error) => {
      toast.error(`Failed to save settings: ${error.message}`);
    },
  });

  const form = useForm({
    defaultValues: {
      appToken: "",
      signingSecret: "",
    },
    onSubmit: async ({ value }) => {
      if (!(value.appToken || value.signingSecret)) {
        toast.error("Please provide at least one value");
        return;
      }
      await mutation.mutateAsync(value).catch(() => undefined);
    },
    validators: {
      onSubmit: z.object({
        appToken: z.string(),
        signingSecret: z.string(),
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
      <form.Field name="appToken">
        {(field) => (
          <div className="space-y-2">
            <Label htmlFor={field.name}>App Token</Label>
            <Input
              id={field.name}
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              placeholder="xapp-1-xxxxxxxxxxxx"
              type="password"
              value={field.state.value}
            />
            <p className="text-muted-foreground text-xs">
              Found in Basic Information → App-Level Tokens. Required for Socket
              Mode.
            </p>
          </div>
        )}
      </form.Field>

      <form.Field name="signingSecret">
        {(field) => (
          <div className="space-y-2">
            <Label htmlFor={field.name}>Signing Secret</Label>
            <Input
              id={field.name}
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              placeholder="xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              type="password"
              value={field.state.value}
            />
            <p className="text-muted-foreground text-xs">
              Found in Basic Information → App Credentials. Required for request
              verification.
            </p>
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
              {state.isSubmitting ? "Saving..." : "Save Settings"}
            </Button>
          </DialogFooter>
        )}
      </form.Subscribe>
    </form>
  );
}

// ============================================================================
// AI Settings Form
// ============================================================================

const AI_PROVIDERS = [
  { value: "openrouter", label: "OpenRouter", placeholder: "sk-or-..." },
  { value: "openai", label: "OpenAI", placeholder: "sk-..." },
] as const;

type AIProviderValue = (typeof AI_PROVIDERS)[number]["value"];

const isAIProvider = (value: string): value is AIProviderValue =>
  AI_PROVIDERS.some((p) => p.value === value);

function AISettingsForm({
  onSuccess,
  currentProvider,
  currentModel,
}: {
  onSuccess: () => void;
  currentProvider: string;
  currentModel: string | null;
}) {
  const [selectedProvider, setSelectedProvider] = useState(currentProvider);

  const mutation = useMutation({
    mutationFn: (value: { provider: string; apiKey: string; model: string }) =>
      client.admin.setAISettings({
        ...(value.provider && isAIProvider(value.provider)
          ? { provider: value.provider }
          : {}),
        ...(value.apiKey ? { apiKey: value.apiKey } : {}),
        ...(value.model ? { model: value.model } : {}),
      }),
    onSuccess: () => {
      toast.success("AI settings saved successfully");
      onSuccess();
    },
    onError: (error) => {
      toast.error(`Failed to save settings: ${error.message}`);
    },
  });

  const form = useForm({
    defaultValues: {
      provider: currentProvider,
      apiKey: "",
      model: currentModel ?? "",
    },
    onSubmit: async ({ value }) => {
      if (!(value.provider || value.apiKey || value.model)) {
        toast.error("Please provide at least one value");
        return;
      }
      await mutation.mutateAsync(value).catch(() => undefined);
    },
    validators: {
      onSubmit: z.object({
        provider: z.string(),
        apiKey: z.string(),
        model: z.string(),
      }),
    },
  });

  const providerInfo = AI_PROVIDERS.find((p) => p.value === selectedProvider);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        e.stopPropagation();
        form.handleSubmit();
      }}
    >
      <form.Field name="provider">
        {(field) => (
          <div className="space-y-2">
            <Label htmlFor={field.name}>Provider</Label>
            <Select
              onValueChange={(value) => {
                field.handleChange(value);
                setSelectedProvider(value);
                form.setFieldValue("model", "");
              }}
              value={field.state.value}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select a provider" />
              </SelectTrigger>
              <SelectContent>
                {AI_PROVIDERS.map((provider) => (
                  <SelectItem key={provider.value} value={provider.value}>
                    {provider.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </form.Field>

      <form.Field name="apiKey">
        {(field) => (
          <div className="space-y-2">
            <Label htmlFor={field.name}>API Key</Label>
            <Input
              id={field.name}
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              placeholder={providerInfo?.placeholder ?? "Enter API key"}
              type="password"
              value={field.state.value}
            />
            <p className="text-muted-foreground text-xs">
              {selectedProvider === "openrouter"
                ? "Get your API key from openrouter.ai/keys"
                : "Get your API key from platform.openai.com/api-keys"}
            </p>
          </div>
        )}
      </form.Field>

      <form.Field name="model">
        {(field) => (
          <div className="space-y-2">
            <Label htmlFor={field.name}>Model</Label>
            <Input
              id={field.name}
              name={field.name}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
              placeholder="Model name (e.g., openai/gpt-4o)"
              value={field.state.value}
            />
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
              {state.isSubmitting ? "Saving..." : "Save Settings"}
            </Button>
          </DialogFooter>
        )}
      </form.Subscribe>
    </form>
  );
}

// ============================================================================
// AI Settings Card
// ============================================================================

function AISettingsCard() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const aiSettings = useQuery(orpc.admin.getAISettings.queryOptions());

  const deleteMutation = useMutation({
    mutationFn: () => client.admin.deleteAISettings({ apiKey: true }),
    onSuccess: () => {
      toast.success("AI API key removed");
      queryClient.invalidateQueries({
        queryKey: orpc.admin.getAISettings.queryOptions().queryKey,
      });
    },
    onError: (error) => {
      toast.error(`Failed to remove settings: ${error.message}`);
    },
  });

  const handleFormSuccess = () => {
    setDialogOpen(false);
    queryClient.invalidateQueries({
      queryKey: orpc.admin.getAISettings.queryOptions().queryKey,
    });
  };

  const data = aiSettings.data;
  const hasEnvApiKey = Boolean(data?.envApiKeyConfigured);
  const isConfigured = Boolean(data?.apiKeyConfigured) || hasEnvApiKey;

  const getStatusText = () => {
    if (aiSettings.isLoading) {
      return "Loading...";
    }
    if (hasEnvApiKey) {
      return "Configured via .env";
    }
    if (data?.apiKeyConfigured) {
      return "Configured";
    }
    return "Not configured";
  };
  const statusText = getStatusText();

  const providerLabel =
    AI_PROVIDERS.find((p) => p.value === (data?.envProvider ?? data?.provider))
      ?.label ?? "OpenRouter";

  const getApiKeyLabel = (): string => {
    if (hasEnvApiKey) {
      return "Set (from .env)";
    }
    if (data?.apiKeyConfigured) {
      return "Set";
    }
    return "Not set";
  };
  const apiKeyLabel = getApiKeyLabel();

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            <CardTitle>AI Provider Configuration</CardTitle>
          </div>
          <Badge variant={isConfigured ? "secondary" : "outline"}>
            {statusText}
          </Badge>
        </div>
        <CardDescription>
          Configure the AI provider and model used for generating responses.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-sm">Provider:</span>
            <Badge variant="secondary">{providerLabel}</Badge>
            {data?.envProvider ? (
              <Badge className="text-xs" variant="outline">
                .env
              </Badge>
            ) : null}
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm">API Key:</span>
            <Badge variant={isConfigured ? "secondary" : "outline"}>
              {apiKeyLabel}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm">Model:</span>
            <Badge variant="outline">
              {data?.envModel ?? data?.model ?? "Default"}
            </Badge>
            {data?.envModel ? (
              <Badge className="text-xs" variant="outline">
                .env
              </Badge>
            ) : null}
          </div>
        </div>

        {hasEnvApiKey ? (
          <p className="text-muted-foreground text-xs">
            Configured via environment variables (AI_PROVIDER, AI_API_KEY,
            AI_MODEL). Update your .env file to change these settings.
          </p>
        ) : (
          <>
            <div className="flex gap-2">
              <Dialog onOpenChange={setDialogOpen} open={dialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Settings2 className="mr-2 h-4 w-4" />
                    {data?.apiKeyConfigured ? "Update Settings" : "Configure"}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Configure AI Provider</DialogTitle>
                    <DialogDescription>
                      Configure the AI provider settings. These are global
                      settings that apply to all organizations.
                    </DialogDescription>
                  </DialogHeader>
                  <AISettingsForm
                    currentModel={data?.model ?? null}
                    currentProvider={data?.provider ?? "openrouter"}
                    onSuccess={handleFormSuccess}
                  />
                </DialogContent>
              </Dialog>

              {data?.apiKeyConfigured && (
                <Button
                  disabled={deleteMutation.isPending}
                  onClick={() => deleteMutation.mutate()}
                  variant="destructive"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  {deleteMutation.isPending ? "Removing..." : "Remove API Key"}
                </Button>
              )}
            </div>

            <p className="text-muted-foreground text-xs">
              Note: Environment variables (AI_PROVIDER, AI_API_KEY, AI_MODEL)
              take precedence over these settings.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Slack Settings Card
// ============================================================================

function SlackSettingsCard() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const slackSettings = useQuery(orpc.admin.getSlackAppSettings.queryOptions());

  const deleteMutation = useMutation({
    mutationFn: () =>
      client.admin.deleteSlackAppSettings({
        appToken: true,
        signingSecret: true,
      }),
    onSuccess: () => {
      toast.success("Slack app settings removed");
      queryClient.invalidateQueries({
        queryKey: orpc.admin.getSlackAppSettings.queryOptions().queryKey,
      });
    },
    onError: (error) => {
      toast.error(`Failed to remove settings: ${error.message}`);
    },
  });

  const handleFormSuccess = () => {
    setDialogOpen(false);
    queryClient.invalidateQueries({
      queryKey: orpc.admin.getSlackAppSettings.queryOptions().queryKey,
    });
  };

  const data = slackSettings.data;
  const envAppToken = Boolean(data?.envAppTokenConfigured);
  const envSigningSecret = Boolean(data?.envSigningSecretConfigured);
  const envFullyConfigured = envAppToken && envSigningSecret;

  const appTokenSet = Boolean(data?.appTokenConfigured) || envAppToken;
  const signingSecretSet =
    Boolean(data?.signingSecretConfigured) || envSigningSecret;
  const isConfigured = appTokenSet && signingSecretSet;

  const getStatusText = () => {
    if (slackSettings.isLoading) {
      return "Loading...";
    }
    if (envFullyConfigured) {
      return "Configured via .env";
    }
    if (isConfigured) {
      return "Configured";
    }
    return "Not configured";
  };
  const statusText = getStatusText();

  const getFieldLabel = (dbSet: boolean, envSet: boolean): string => {
    if (envSet) {
      return "Set (from .env)";
    }
    return dbSet ? "Set" : "Not set";
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Slack className="h-5 w-5" />
            <CardTitle>Slack App Configuration</CardTitle>
          </div>
          <Badge variant={isConfigured ? "secondary" : "outline"}>
            {statusText}
          </Badge>
        </div>
        <CardDescription>
          Configure the global Slack app credentials for Socket Mode.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-sm">App Token:</span>
            <Badge variant={appTokenSet ? "secondary" : "outline"}>
              {getFieldLabel(Boolean(data?.appTokenConfigured), envAppToken)}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm">Signing Secret:</span>
            <Badge variant={signingSecretSet ? "secondary" : "outline"}>
              {getFieldLabel(
                Boolean(data?.signingSecretConfigured),
                envSigningSecret
              )}
            </Badge>
          </div>
        </div>

        {envFullyConfigured ? (
          <p className="text-muted-foreground text-xs">
            Configured via environment variables (SLACK_APP_TOKEN,
            SLACK_SIGNING_SECRET). Update your .env file to change these
            settings.
          </p>
        ) : (
          <>
            <div className="flex gap-2">
              <Dialog onOpenChange={setDialogOpen} open={dialogOpen}>
                <DialogTrigger asChild>
                  <Button variant="outline">
                    <Key className="mr-2 h-4 w-4" />
                    {isConfigured ? "Update Settings" : "Configure"}
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Configure Slack App</DialogTitle>
                    <DialogDescription>
                      Enter your Slack app credentials. These are global
                      settings that apply to all organizations.
                    </DialogDescription>
                  </DialogHeader>
                  <SlackAppSettingsForm onSuccess={handleFormSuccess} />
                </DialogContent>
              </Dialog>

              {Boolean(data?.appTokenConfigured) &&
                Boolean(data?.signingSecretConfigured) && (
                  <Button
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate()}
                    variant="destructive"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    {deleteMutation.isPending ? "Removing..." : "Remove"}
                  </Button>
                )}
            </div>

            <p className="text-muted-foreground text-xs">
              Note: Environment variables take precedence over these settings.
              If SLACK_APP_TOKEN and SLACK_SIGNING_SECRET are set in .env, those
              will be used instead.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Bot Status Card
// ============================================================================

function BotStatusCard() {
  const botStatus = useQuery({
    ...orpc.admin.getBotStatus.queryOptions(),
    refetchInterval: 10_000,
  });

  const invalidate = () =>
    queryClient.invalidateQueries({
      queryKey: orpc.admin.getBotStatus.queryOptions().queryKey,
    });

  const startMutation = useMutation({
    mutationFn: () => client.admin.startBot(),
    onSuccess: () => {
      toast.success("Bot started");
      invalidate();
    },
    onError: (error) => toast.error(`Failed to start bot: ${error.message}`),
  });

  const stopMutation = useMutation({
    mutationFn: () => client.admin.stopBot(),
    onSuccess: () => {
      toast.success("Bot stopped");
      invalidate();
    },
    onError: (error) => toast.error(`Failed to stop bot: ${error.message}`),
  });

  const restartMutation = useMutation({
    mutationFn: () => client.admin.restartBot(),
    onSuccess: () => {
      toast.success("Bot restarted");
      invalidate();
    },
    onError: (error) => toast.error(`Failed to restart bot: ${error.message}`),
  });

  const isLoaded = !botStatus.isLoading && botStatus.data !== undefined;
  const isRunning = botStatus.data?.running ?? false;
  const errorMessage = botStatus.data?.error ?? null;
  const isBusy =
    startMutation.isPending ||
    stopMutation.isPending ||
    restartMutation.isPending;

  const getBadgeVariant = ():
    | "default"
    | "secondary"
    | "destructive"
    | "outline" => {
    if (!isLoaded) {
      return "secondary";
    }
    if (errorMessage) {
      return "destructive";
    }
    return isRunning ? "default" : "outline";
  };

  const getStatusLabel = (): string => {
    if (!isLoaded) {
      return "Loading...";
    }
    if (errorMessage) {
      return "Error";
    }
    return isRunning ? "Running" : "Stopped";
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5" />
            <CardTitle>Bot Status</CardTitle>
          </div>
          <Badge variant={getBadgeVariant()}>{getStatusLabel()}</Badge>
        </div>
        <CardDescription>
          Control the Slack bot lifecycle. Restarting will pick up any new
          configuration changes.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col gap-3">
          {errorMessage ? (
            <div className="flex items-start gap-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-destructive text-sm">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          ) : null}
          <div className="flex gap-2">
            {isRunning ? (
              <Button
                disabled={!isLoaded || isBusy}
                onClick={() => stopMutation.mutate()}
                variant="destructive"
              >
                <Square className="mr-2 h-4 w-4" />
                {stopMutation.isPending ? "Stopping..." : "Stop"}
              </Button>
            ) : (
              <Button
                disabled={!isLoaded || isBusy}
                onClick={() => startMutation.mutate()}
                variant="default"
              >
                <Play className="mr-2 h-4 w-4" />
                {startMutation.isPending ? "Starting..." : "Start"}
              </Button>
            )}
            <Button
              disabled={!isLoaded || isBusy}
              onClick={() => restartMutation.mutate()}
              variant="outline"
            >
              <RefreshCw className="mr-2 h-4 w-4" />
              {restartMutation.isPending ? "Restarting..." : "Restart"}
            </Button>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Main Page
// ============================================================================

function AdminSettingsPage() {
  return (
    <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
      <div className="mb-6">
        <div className="flex items-center gap-2">
          <Shield className="h-6 w-6" />
          <h1 className="font-bold text-2xl">Admin Settings</h1>
        </div>
        <p className="text-muted-foreground">
          Manage global application settings. These settings apply to all
          organizations.
        </p>
      </div>

      <div className="grid gap-6">
        <BotStatusCard />
        <AISettingsCard />
        <SlackSettingsCard />
      </div>
    </main>
  );
}
