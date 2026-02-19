import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Settings2, Sparkles, Trash2 } from "lucide-react";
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
import { client, orpc, queryClient } from "@/utils/orpc";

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

export { AISettingsCard };
