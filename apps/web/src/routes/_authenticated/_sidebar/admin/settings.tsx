import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { createFileRoute, redirect } from "@tanstack/react-router";
import {
  Bot,
  CheckCircle2,
  Key,
  RefreshCw,
  Shield,
  Slack,
  Trash2,
  XCircle,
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
import { getUserSession } from "@/functions/get-user-session";
import { client, orpc, queryClient } from "@/utils/orpc";

export const Route = createFileRoute("/_authenticated/_sidebar/admin/settings")(
  {
    beforeLoad: async () => {
      const session = await getUserSession();
      if (session?.user?.role !== "admin") {
        throw redirect({ to: "/dashboard" });
      }
    },
    component: AdminSettingsPage,
  }
);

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

function StatusIndicator({
  connected,
  label,
}: {
  connected: boolean;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      {connected ? (
        <CheckCircle2 className="h-4 w-4 text-green-500" />
      ) : (
        <XCircle className="h-4 w-4 text-muted-foreground" />
      )}
      <span className="text-sm">{label}</span>
    </div>
  );
}

function AdminSettingsPage() {
  const [dialogOpen, setDialogOpen] = useState(false);

  const slackSettings = useQuery(orpc.admin.getSlackAppSettings.queryOptions());
  const botStatus = useQuery({
    ...orpc.admin.getBotStatus.queryOptions(),
    refetchInterval: (query) => (query.state.data?.restarting ? 1000 : 5000),
  });

  const restartMutation = useMutation({
    mutationFn: () => client.admin.restartBot(),
    onSuccess: () => {
      toast.success("Bot restart initiated");
      // Immediately refetch to get the restarting state
      queryClient
        .refetchQueries({
          queryKey: orpc.admin.getBotStatus.queryOptions().queryKey,
        })
        .catch(() => undefined);
    },
    onError: (error) => {
      toast.error(`Failed to restart bot: ${error.message}`);
    },
  });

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

  const isConfigured =
    slackSettings.data?.appTokenConfigured &&
    slackSettings.data?.signingSecretConfigured;

  const getStatusText = (): string => {
    if (slackSettings.isLoading) {
      return "Loading...";
    }
    return isConfigured ? "Configured" : "Not configured";
  };

  const getBotStatusText = (): string => {
    if (botStatus.isLoading) {
      return "Loading...";
    }
    if (botStatus.data?.restarting) {
      return "Restarting...";
    }
    return botStatus.data?.running ? "Running" : "Stopped";
  };

  const getBotStatusVariant = (): "secondary" | "destructive" | "outline" => {
    if (botStatus.data?.restarting) {
      return "outline";
    }
    return botStatus.data?.running ? "secondary" : "destructive";
  };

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
        {/* Bot Status Card */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5" />
                <CardTitle>Bot Status</CardTitle>
              </div>
              <Badge variant={getBotStatusVariant()}>
                {getBotStatusText()}
              </Badge>
            </div>
            <CardDescription>
              Current status of the Ticky Bot and its integrations.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <StatusIndicator
                connected={botStatus.data?.slackConnected ?? false}
                label="Slack"
              />
              <StatusIndicator
                connected={botStatus.data?.jiraConnected ?? false}
                label="Jira"
              />
              <StatusIndicator
                connected={botStatus.data?.githubConnected ?? false}
                label="GitHub"
              />
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-green-500" />
                <span className="text-sm">
                  AI: {botStatus.data?.aiModel ?? "Not configured"}
                </span>
              </div>
            </div>

            <div className="flex gap-2">
              <Button
                disabled={
                  restartMutation.isPending || botStatus.data?.restarting
                }
                onClick={() => restartMutation.mutate()}
                variant="outline"
              >
                <RefreshCw
                  className={`mr-2 h-4 w-4 ${restartMutation.isPending || botStatus.data?.restarting ? "animate-spin" : ""}`}
                />
                {restartMutation.isPending || botStatus.data?.restarting
                  ? "Restarting..."
                  : "Restart Bot"}
              </Button>
            </div>

            <p className="text-muted-foreground text-xs">
              Restarting the bot will reload all configurations and reconnect to
              all services.
            </p>
          </CardContent>
        </Card>

        {/* Slack Configuration Card */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Slack className="h-5 w-5" />
                <CardTitle>Slack App Configuration</CardTitle>
              </div>
              <Badge variant={isConfigured ? "secondary" : "outline"}>
                {getStatusText()}
              </Badge>
            </div>
            <CardDescription>
              Configure the global Slack app credentials for Socket Mode. These
              are used if not set via environment variables.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-sm">App Token (SLACK_APP_TOKEN):</span>
                <Badge
                  variant={
                    slackSettings.data?.appTokenConfigured
                      ? "secondary"
                      : "outline"
                  }
                >
                  {slackSettings.data?.appTokenConfigured ? "Set" : "Not set"}
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm">
                  Signing Secret (SLACK_SIGNING_SECRET):
                </span>
                <Badge
                  variant={
                    slackSettings.data?.signingSecretConfigured
                      ? "secondary"
                      : "outline"
                  }
                >
                  {slackSettings.data?.signingSecretConfigured
                    ? "Set"
                    : "Not set"}
                </Badge>
              </div>
            </div>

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

              {isConfigured && (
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
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
