import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

export interface MultiSelectSectionProps {
  label: string;
  items: string[];
  options: string[];
  selectLabel: string;
  searchPlaceholder: string;
  emptyLabel: string;
  loadingLabel: string;
  errorLabel: string;
  disabled: boolean;
  loading: boolean;
  error: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggle: (value: string) => void;
  onRemove: (value: string) => void;
}

export function MultiSelectSection({
  label,
  items,
  options,
  selectLabel,
  searchPlaceholder,
  emptyLabel,
  loadingLabel,
  errorLabel,
  disabled,
  loading,
  error,
  open,
  onOpenChange,
  onToggle,
  onRemove,
}: MultiSelectSectionProps) {
  return (
    <div className="space-y-2">
      <Label className="block">{label}</Label>
      <div className="flex flex-wrap gap-1">
        {items.length > 0 ? (
          items.map((item) => (
            <Badge
              className="flex items-center gap-1"
              key={item}
              variant="secondary"
            >
              <span>{item}</span>
              <Button
                aria-label={`Remove ${item}`}
                className="h-4 w-4 p-0"
                onClick={() => onRemove(item)}
                size="icon"
                type="button"
                variant="ghost"
              >
                <X className="h-3 w-3" />
              </Button>
            </Badge>
          ))
        ) : (
          <span className="text-muted-foreground text-sm">No restrictions</span>
        )}
      </div>
      <Popover onOpenChange={onOpenChange} open={open}>
        <PopoverTrigger asChild>
          <Button
            className="justify-between"
            disabled={disabled}
            type="button"
            variant="outline"
          >
            {selectLabel}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="p-0">
          <Command>
            <CommandInput placeholder={searchPlaceholder} />
            <CommandList>
              {loading ? (
                <CommandEmpty>{loadingLabel}</CommandEmpty>
              ) : (
                <>
                  <CommandEmpty>{emptyLabel}</CommandEmpty>
                  <CommandGroup>
                    {options.map((option) => (
                      <CommandItem
                        data-checked={items.includes(option)}
                        key={option}
                        onSelect={() => onToggle(option)}
                        value={option}
                      >
                        {option}
                      </CommandItem>
                    ))}
                  </CommandGroup>
                </>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      {error && <p className="text-destructive text-sm">{errorLabel}</p>}
    </div>
  );
}
