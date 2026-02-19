import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatDuration, formatPercentage } from "@/utils/format";

interface TopUserEntry {
  readonly email: string;
  readonly sessionCount: number;
  readonly completedCount: number;
  readonly avgDurationMs: number;
}

interface TopUsersTableProps {
  readonly data: readonly TopUserEntry[] | undefined;
}

export function TopUsersTable({ data }: TopUsersTableProps) {
  if (!data?.length) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Top Users</CardTitle>
          <CardDescription>No user data available</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Top Users</CardTitle>
        <CardDescription>Most active users by session count</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead className="text-right">Sessions</TableHead>
              <TableHead className="text-right">Success Rate</TableHead>
              <TableHead className="text-right">Avg Duration</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((user) => (
              <TableRow key={user.email}>
                <TableCell className="font-medium">{user.email}</TableCell>
                <TableCell className="text-right">
                  {user.sessionCount}
                </TableCell>
                <TableCell className="text-right">
                  {user.sessionCount > 0
                    ? formatPercentage(user.completedCount / user.sessionCount)
                    : "-"}
                </TableCell>
                <TableCell className="text-right">
                  {formatDuration(user.avgDurationMs)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
