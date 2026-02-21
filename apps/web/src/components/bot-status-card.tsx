import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertTriangle, Bot, Play, RefreshCw, Square } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { client, orpc, queryClient } from "@/utils/orpc";

const POLL_DRAINING_MS = 2000;
const POLL_ACTIVE_SESSIONS_MS = 5000;
const POLL_NORMAL_MS = 10_000;

function getRefetchInterval(data?: {
  draining: boolean;
  activeSessionCount: number;
}): number {
  if (data?.draining) {
    return POLL_DRAINING_MS;
  }
  if (data?.activeSessionCount && data.activeSessionCount > 0) {
    return POLL_ACTIVE_SESSIONS_MS;
  }
  return POLL_NORMAL_MS;
}

function ConfirmWithSessionsDialog({
  title,
  actionLabel,
  activeSessionCount,
  onConfirm,
  trigger,
}: {
  title: string;
  actionLabel: string;
  activeSessionCount: number;
  onConfirm: () => void;
  trigger: React.ReactNode;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            There {activeSessionCount === 1 ? "is" : "are"}{" "}
            {String(activeSessionCount)} active session
            {activeSessionCount !== 1 ? "s" : ""}. The bot will wait up to ~100
            seconds for them to finish. Any remaining sessions will be aborted
            and their users notified.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} variant="destructive">
            {actionLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type BadgeVariant = "default" | "secondary" | "destructive" | "outline";

function getBotBadgeVariant(
  isLoaded: boolean,
  isDraining: boolean,
  errorMessage: string | null,
  isRunning: boolean
): BadgeVariant {
  if (!isLoaded || isDraining) {
    return "secondary";
  }
  if (errorMessage) {
    return "destructive";
  }
  return isRunning ? "default" : "outline";
}

function getBotStatusLabel(
  isLoaded: boolean,
  isDraining: boolean,
  errorMessage: string | null,
  isRunning: boolean
): string {
  if (!isLoaded) {
    return "Loading...";
  }
  if (isDraining) {
    return "Stopping...";
  }
  if (errorMessage) {
    return "Error";
  }
  return isRunning ? "Running" : "Stopped";
}

function StopButton({
  disabled,
  hasActiveSessions,
  activeSessionCount,
  onStop,
}: {
  disabled: boolean;
  hasActiveSessions: boolean;
  activeSessionCount: number;
  onStop: () => void;
}) {
  const button = (
    <Button disabled={disabled} variant="destructive">
      <Square className="mr-2 h-4 w-4" />
      Stop
    </Button>
  );

  if (hasActiveSessions) {
    return (
      <ConfirmWithSessionsDialog
        actionLabel="Stop Anyway"
        activeSessionCount={activeSessionCount}
        onConfirm={onStop}
        title="Stop bot with active sessions?"
        trigger={button}
      />
    );
  }

  return (
    <Button disabled={disabled} onClick={onStop} variant="destructive">
      <Square className="mr-2 h-4 w-4" />
      Stop
    </Button>
  );
}

function RestartButton({
  disabled,
  isPending,
  hasActiveSessions,
  activeSessionCount,
  onRestart,
}: {
  disabled: boolean;
  isPending: boolean;
  hasActiveSessions: boolean;
  activeSessionCount: number;
  onRestart: () => void;
}) {
  const button = (
    <Button disabled={disabled} variant="outline">
      <RefreshCw className="mr-2 h-4 w-4" />
      {isPending ? "Restarting..." : "Restart"}
    </Button>
  );

  if (hasActiveSessions) {
    return (
      <ConfirmWithSessionsDialog
        actionLabel="Restart Anyway"
        activeSessionCount={activeSessionCount}
        onConfirm={onRestart}
        title="Restart bot with active sessions?"
        trigger={button}
      />
    );
  }

  return (
    <Button disabled={disabled} onClick={onRestart} variant="outline">
      <RefreshCw className="mr-2 h-4 w-4" />
      {isPending ? "Restarting..." : "Restart"}
    </Button>
  );
}

export function BotStatusCard() {
  const botStatus = useQuery({
    ...orpc.admin.getBotStatus.queryOptions(),
    refetchInterval: (query) => getRefetchInterval(query.state.data),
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
      toast.success("Bot is stopping...");
      invalidate();
    },
    onError: (error) => toast.error(`Failed to stop bot: ${error.message}`),
  });

  const restartMutation = useMutation({
    mutationFn: () => client.admin.restartBot(),
    onSuccess: () => {
      toast.success("Bot is restarting...");
      invalidate();
    },
    onError: (error) => toast.error(`Failed to restart bot: ${error.message}`),
  });

  const isLoaded = !botStatus.isLoading && botStatus.data !== undefined;
  const isRunning = botStatus.data?.running ?? false;
  const isDraining = botStatus.data?.draining ?? false;
  const activeSessionCount = botStatus.data?.activeSessionCount ?? 0;
  const errorMessage = botStatus.data?.error ?? null;
  const isBusy =
    isDraining ||
    startMutation.isPending ||
    stopMutation.isPending ||
    restartMutation.isPending;
  const hasActiveSessions = isRunning && activeSessionCount > 0;
  const buttonsDisabled = !isLoaded || isBusy;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bot className="h-5 w-5" />
            <CardTitle>Bot Status</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            {hasActiveSessions ? (
              <span className="text-muted-foreground text-sm">
                {String(activeSessionCount)} active session
                {activeSessionCount !== 1 ? "s" : ""}
              </span>
            ) : null}
            <Badge
              variant={getBotBadgeVariant(
                isLoaded,
                isDraining,
                errorMessage,
                isRunning
              )}
            >
              {getBotStatusLabel(isLoaded, isDraining, errorMessage, isRunning)}
            </Badge>
          </div>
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
              <StopButton
                activeSessionCount={activeSessionCount}
                disabled={buttonsDisabled}
                hasActiveSessions={hasActiveSessions}
                onStop={() => stopMutation.mutate()}
              />
            ) : (
              <Button
                disabled={buttonsDisabled}
                onClick={() => startMutation.mutate()}
                variant="default"
              >
                <Play className="mr-2 h-4 w-4" />
                {startMutation.isPending ? "Starting..." : "Start"}
              </Button>
            )}
            <RestartButton
              activeSessionCount={activeSessionCount}
              disabled={buttonsDisabled}
              hasActiveSessions={hasActiveSessions}
              isPending={restartMutation.isPending}
              onRestart={() => restartMutation.mutate()}
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
