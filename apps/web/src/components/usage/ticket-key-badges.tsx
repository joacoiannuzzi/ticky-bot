import { Badge } from "@/components/ui/badge";

interface TicketKeyBadgesProps {
  readonly ticketKeys: readonly string[];
}

export function TicketKeyBadges({ ticketKeys }: TicketKeyBadgesProps) {
  if (ticketKeys.length === 0) {
    return <span className="text-muted-foreground">-</span>;
  }

  return (
    <div className="flex flex-wrap gap-1">
      {ticketKeys.map((key) => (
        <Badge key={key} variant="secondary">
          {key}
        </Badge>
      ))}
    </div>
  );
}
