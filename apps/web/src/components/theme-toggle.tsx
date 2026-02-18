import Cookies from "js-cookie";
import type { LucideIcon } from "lucide-react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";
import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export const THEME_COOKIE_NAME = "theme";
const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

function ThemeButton({
  icon: Icon,
  isSelected,
  label,
  onClick,
}: {
  icon: LucideIcon;
  isSelected: boolean;
  label: string;
  onClick: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          className="flex-1"
          onClick={onClick}
          size="icon"
          variant={isSelected ? "default" : "ghost"}
        >
          <Icon className="h-4 w-4" />
          <span className="sr-only">{label} theme</span>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function ThemeToggleSkeleton() {
  return (
    <div className="w-full">
      <Skeleton className="h-9 w-full rounded-md group-data-[collapsible=icon]:hidden" />
      <Skeleton className="ml-1 hidden size-7 rounded-md group-data-[collapsible=icon]:block" />
    </div>
  );
}

const themes = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  const handleThemeChange = (value: string) => {
    setTheme(value);
    const result = Cookies.set(THEME_COOKIE_NAME, value, {
      expires: THEME_COOKIE_MAX_AGE,
      path: "/",
    });
    if (result) {
      // biome-ignore lint/suspicious/noDocumentCookie: We need to set the cookie for the server to use
      document.cookie = result;
    }
  };

  return (
    <div className="w-full">
      <ButtonGroup className="w-full rounded-md border group-data-[collapsible=icon]:hidden">
        {themes.map(({ value, label, icon }) => (
          <ThemeButton
            icon={icon}
            isSelected={theme === value}
            key={value}
            label={label}
            onClick={() => handleThemeChange(value)}
          />
        ))}
      </ButtonGroup>

      <div className="ml-1 hidden w-full justify-start group-data-[collapsible=icon]:flex">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button className="size-7" size="icon" variant="default">
              <Sun className="size-4 rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
              <Moon className="absolute size-4 rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
              <span className="sr-only">Toggle theme</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="right">
            <DropdownMenuRadioGroup
              onValueChange={(v) => handleThemeChange(v)}
              value={theme ?? "system"}
            >
              {themes.map(({ value, label, icon: Icon }) => (
                <DropdownMenuRadioItem
                  className="cursor-pointer"
                  key={value}
                  value={value}
                >
                  <span aria-hidden className="mr-2">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="mr-1 font-medium">{label}</span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}
