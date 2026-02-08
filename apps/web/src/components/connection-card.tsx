import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DetailItem } from "../utils/config-helpers";

export interface ConnectionCardProps {
  title: string;
  description: string;
  icon: ReactNode;
  buttonIcon: ReactNode;
  connected: boolean;
  isLoading: boolean;
  isConnecting: boolean;
  buttonLabel: string;
  details: DetailItem[];
  onConnect: () => Promise<void>;
  secondaryAction?: ReactNode;
}

const getConnectionStatusText = (
  isLoading: boolean,
  connected: boolean
): string => {
  if (isLoading) {
    return "Checking connection";
  }

  if (connected) {
    return "Connected";
  }

  return "Not connected";
};

export function ConnectionCard({
  title,
  description,
  icon,
  buttonIcon,
  connected,
  isLoading,
  isConnecting,
  buttonLabel,
  details,
  onConnect,
  secondaryAction,
}: ConnectionCardProps) {
  const statusText = getConnectionStatusText(isLoading, connected);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2">
          {icon}
          <CardTitle>{title}</CardTitle>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-2">
          <Badge variant={connected ? "secondary" : "outline"}>
            {statusText}
          </Badge>
        </div>
        {details.length > 0 ? (
          <div className="mt-3 space-y-1 text-muted-foreground text-xs">
            {details.map((detail) => (
              <p key={detail.label}>
                {detail.label}: {detail.value}
              </p>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-muted-foreground text-xs">
            Connect to see account details.
          </p>
        )}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <Button disabled={isConnecting} onClick={onConnect} variant="outline">
            {buttonIcon}
            <span className="ml-2">
              {isConnecting ? `Connecting ${title}...` : buttonLabel}
            </span>
          </Button>
          {secondaryAction}
        </div>
        <p className="mt-3 text-muted-foreground text-xs">
          We redirect you to {title} to complete the connection.
        </p>
      </CardContent>
    </Card>
  );
}
