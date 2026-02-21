import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const sizeClasses = {
  sm: "size-4",
  md: "size-6",
  lg: "size-8",
};

interface LoaderProps {
  readonly size?: "sm" | "md" | "lg";
  readonly className?: string;
}

export default function Loader({ size = "md", className }: LoaderProps) {
  return (
    <div
      className={cn("flex h-full items-center justify-center pt-8", className)}
    >
      <Loader2 className={cn("animate-spin", sizeClasses[size])} />
    </div>
  );
}
