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

const AI_PROVIDERS = [
  { value: "openrouter", label: "OpenRouter", placeholder: "sk-or-..." },
  { value: "openai", label: "OpenAI", placeholder: "sk-..." },
] as const;

type AIProviderValue = (typeof AI_PROVIDERS)[number]["value"];

const isAIProvider = (value: string): value is AIProviderValue =>
  AI_PROVIDERS.some((p) => p.value === value);

function OrgAISettingsForm({
  onSuccess,
  currentProvider,
  currentModel,
  organizationId,
}: {
  readonly onSuccess: () => void;
  readonly currentProvider: string;
  readonly currentModel: string | null;
  readonly organizationId: string;
}) {
  const [selectedProvider, setSelectedProvider] = useState(currentProvider);

  const mutation = useMutation({
    mutationFn: (value: { provider: string; apiKey: string; model: string }) =>
      client.organization.setAISettings({
        organizationId,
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

export function OrgAISettingsCard({
  organizationId,
}: {
  readonly organizationId: string;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const aiSettings = useQuery({
    ...orpc.organization.getAISettings.queryOptions({
      input: { organizationId },
    }),
    enabled: Boolean(organizationId),
  });

  const deleteMutation = useMutation({
    mutationFn: () =>
      client.organization.deleteAISettings({
        organizationId,
        apiKey: true,
      }),
    onSuccess: () => {
      toast.success("AI API key removed");
      queryClient.invalidateQueries({
        queryKey: orpc.organization.getAISettings.queryOptions({
          input: { organizationId },
        }).queryKey,
      });
    },
    onError: (error) => {
      toast.error(`Failed to remove settings: ${error.message}`);
    },
  });

  const handleFormSuccess = () => {
    setDialogOpen(false);
    queryClient.invalidateQueries({
      queryKey: orpc.organization.getAISettings.queryOptions({
        input: { organizationId },
      }).queryKey,
    });
  };

  const data = aiSettings.data;
  const allowCustomAI = data?.allowCustomAI ?? false;
  const isConfigured = Boolean(data?.apiKeyConfigured);

  if (!allowCustomAI) {
    return null;
  }

  const getStatusText = () => {
    if (aiSettings.isLoading) {
      return "Loading...";
    }
    if (isConfigured) {
      return "Configured";
    }
    return "Using global";
  };
  const statusText = getStatusText();

  const providerLabel =
    AI_PROVIDERS.find((p) => p.value === data?.provider)?.label ?? "OpenRouter";

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5" />
            <CardTitle>AI Provider</CardTitle>
          </div>
          <Badge variant={isConfigured ? "secondary" : "outline"}>
            {statusText}
          </Badge>
        </div>
        <CardDescription>
          Optionally configure a custom AI provider for this organization. If
          not set, the global AI configuration will be used automatically.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <span className="text-sm">Provider:</span>
            <Badge variant="secondary">{providerLabel}</Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm">API Key:</span>
            <Badge variant={isConfigured ? "secondary" : "outline"}>
              {isConfigured ? "Set" : "Not set"}
            </Badge>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm">Model:</span>
            <Badge variant="outline">{data?.model ?? "Default"}</Badge>
          </div>
        </div>

        <div className="flex gap-2">
          <Dialog onOpenChange={setDialogOpen} open={dialogOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <Settings2 className="mr-2 h-4 w-4" />
                {isConfigured ? "Update Settings" : "Configure"}
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Configure AI Provider</DialogTitle>
                <DialogDescription>
                  Configure AI provider settings for this organization. These
                  settings override the global configuration.
                </DialogDescription>
              </DialogHeader>
              <OrgAISettingsForm
                currentModel={data?.model ?? null}
                currentProvider={data?.provider ?? "openrouter"}
                onSuccess={handleFormSuccess}
                organizationId={organizationId}
              />
            </DialogContent>
          </Dialog>

          {isConfigured && (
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

        {!isConfigured && (
          <p className="text-muted-foreground text-xs">
            No custom AI provider configured. The global AI configuration will
            be used.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
