import { useForm } from "@tanstack/react-form";
import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Key, Shield, Slack, Trash2 } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";
import z from "zod";
import { AISettingsCard } from "@/components/admin-settings-cards";
import { BotStatusCard } from "@/components/bot-status-card";
import { CardSkeleton } from "@/components/card-skeleton";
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
import { orpc, queryClient } from "@/utils/orpc";

export const Route = createFileRoute("/app/_sidebar/admin/settings")({
  loader: ({ context: { queryClient, orpc } }) =>
    Promise.all([
      queryClient.ensureQueryData(orpc.admin.getBotStatus.queryOptions()),
      queryClient.ensureQueryData(orpc.admin.getAISettings.queryOptions()),
      queryClient.ensureQueryData(
        orpc.admin.getSlackAppSettings.queryOptions()
      ),
    ]),
  component: AdminSettingsPage,
});

// ============================================================================
// Slack Settings Form
// ============================================================================

function SlackAppSettingsForm({ onSuccess }: { onSuccess: () => void }) {
  const mutation = useMutation(
    orpc.admin.setSlackAppSettings.mutationOptions({
      onSuccess: () => {
        toast.success("Slack app settings saved successfully");
        onSuccess();
      },
      onError: (error) => {
        toast.error(`Failed to save settings: ${error.message}`);
      },
    })
  );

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
      await mutation
        .mutateAsync({
          ...(value.appToken ? { appToken: value.appToken } : {}),
          ...(value.signingSecret
            ? { signingSecret: value.signingSecret }
            : {}),
        })
        .catch(() => undefined);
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
              Found in Basic Information &rarr; App-Level Tokens. Required for
              Socket Mode.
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
              Found in Basic Information &rarr; App Credentials. Required for
              request verification.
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
// Slack Settings Card
// ============================================================================

function SlackSettingsCard() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const slackSettings = useSuspenseQuery(
    orpc.admin.getSlackAppSettings.queryOptions()
  );

  const deleteMutation = useMutation(
    orpc.admin.deleteSlackAppSettings.mutationOptions({
      onSuccess: () => {
        toast.success("Slack app settings removed");
        queryClient.invalidateQueries({
          queryKey: orpc.admin.getSlackAppSettings.queryOptions().queryKey,
        });
      },
      onError: (error) => {
        toast.error(`Failed to remove settings: ${error.message}`);
      },
    })
  );

  const handleFormSuccess = () => {
    setDialogOpen(false);
    queryClient.invalidateQueries({
      queryKey: orpc.admin.getSlackAppSettings.queryOptions().queryKey,
    });
  };

  const { data } = slackSettings;
  const envAppToken = Boolean(data.envAppTokenConfigured);
  const envSigningSecret = Boolean(data.envSigningSecretConfigured);
  const envFullyConfigured = envAppToken && envSigningSecret;

  const appTokenSet = Boolean(data.appTokenConfigured) || envAppToken;
  const signingSecretSet =
    Boolean(data.signingSecretConfigured) || envSigningSecret;
  const isConfigured = appTokenSet && signingSecretSet;

  const getStatusText = () => {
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
              {getFieldLabel(Boolean(data.appTokenConfigured), envAppToken)}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm">Signing Secret:</span>
            <Badge variant={signingSecretSet ? "secondary" : "outline"}>
              {getFieldLabel(
                Boolean(data.signingSecretConfigured),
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

              {Boolean(data.appTokenConfigured) &&
                Boolean(data.signingSecretConfigured) && (
                  <Button
                    disabled={deleteMutation.isPending}
                    onClick={() =>
                      deleteMutation.mutate({
                        appToken: true,
                        signingSecret: true,
                      })
                    }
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
        <Suspense fallback={<CardSkeleton />}>
          <BotStatusCard />
        </Suspense>
        <Suspense fallback={<CardSkeleton />}>
          <AISettingsCard />
        </Suspense>
        <Suspense fallback={<CardSkeleton />}>
          <SlackSettingsCard />
        </Suspense>
      </div>
    </main>
  );
}
