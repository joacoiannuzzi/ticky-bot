import { Settings } from "lucide-react";

export function NoOrganization() {
  return (
    <main className="container mx-auto h-full overflow-y-auto p-4 md:p-6">
      <div className="flex flex-col items-center justify-center py-12">
        <Settings className="mb-4 h-12 w-12 text-muted-foreground" />
        <h2 className="mb-2 font-semibold text-lg">No Organization Selected</h2>
        <p className="text-center text-muted-foreground">
          Please select an organization from the sidebar to view usage data.
        </p>
      </div>
    </main>
  );
}
