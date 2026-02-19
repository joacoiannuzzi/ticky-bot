import { Badge } from "@/components/ui/badge";

interface TicketKeyBadgesProps {
  readonly ticketKeys: readonly string[];
  readonly jiraHost?: string | null | undefined;
}

export function TicketKeyBadges({
  ticketKeys,
  jiraHost,
}: TicketKeyBadgesProps) {
  if (ticketKeys.length === 0) {
    return <span className="text-muted-foreground">-</span>;
  }

  return (
    <div className="flex flex-wrap gap-1">
      {ticketKeys.map((key) =>
        jiraHost ? (
          <a
            href={`${jiraHost}/browse/${key}`}
            key={key}
            rel="noopener noreferrer"
            target="_blank"
          >
            <Badge
              className="transition-colors hover:bg-primary/80"
              variant="secondary"
            >
              {key}
            </Badge>
          </a>
        ) : (
          <Badge key={key} variant="secondary">
            {key}
          </Badge>
        )
      )}
    </div>
  );
}
