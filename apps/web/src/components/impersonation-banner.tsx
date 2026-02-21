import { useMutation, useSuspenseQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Eye, X } from "lucide-react";
import { toast } from "sonner";
import { authClient } from "@/lib/auth-client";
import { sessionQueryOptions } from "@/lib/auth-query-options";
import { Button } from "./ui/button";

export function ImpersonationBanner() {
  const session = useSuspenseQuery(sessionQueryOptions());
  const router = useRouter();

  const stopMutation = useMutation({
    mutationFn: () => authClient.admin.stopImpersonating(),
    onSuccess: () => {
      toast.success("Impersonation ended");
      router.invalidate();
      if (typeof window !== "undefined") {
        window.location.href = "/app";
      }
    },
    onError: (error) => {
      toast.error(`Failed to stop impersonation: ${error.message}`);
    },
  });

  const impersonatedBy = session.data?.session?.impersonatedBy;

  if (!impersonatedBy) {
    return null;
  }

  return (
    <div className="fixed right-4 bottom-10 z-50 flex items-center gap-2 rounded-lg border border-destructive/50 bg-destructive/10 px-3 py-2 shadow-lg backdrop-blur-sm">
      <Eye className="h-4 w-4 text-destructive" />
      <span className="font-medium text-destructive text-sm">
        Impersonating user
      </span>
      <Button
        className="ml-1 h-6 w-6"
        disabled={stopMutation.isPending}
        onClick={() => stopMutation.mutate()}
        size="icon"
        variant="ghost"
      >
        <X className="h-3 w-3" />
      </Button>
    </div>
  );
}
