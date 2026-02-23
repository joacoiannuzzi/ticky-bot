import { Link, useLocation } from "@tanstack/react-router";

const navItems = [
  { path: "/app/organization/settings", label: "Settings" },
  { path: "/app/organization/members", label: "Members" },
] as const;

export function OrganizationNav() {
  const location = useLocation();
  const currentPath = location.pathname;

  return (
    <div className="hidden md:block">
      <div className="flex w-48 flex-col gap-1 lg:w-60">
        {navItems.map((item) => (
          <Link
            className={`rounded-md px-3 py-2 text-sm ${
              currentPath === item.path ? "font-semibold" : "text-foreground/70"
            }`}
            key={item.path}
            to={item.path}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
