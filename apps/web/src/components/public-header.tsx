import { Link } from "@tanstack/react-router";
import { ArrowRight, Bot } from "lucide-react";
import { Button } from "@/components/ui/button";

interface PublicHeaderProps {
  showAuthButtons?: boolean;
  isLoggedIn?: boolean;
}

export function PublicHeader({
  showAuthButtons = true,
  isLoggedIn = false,
}: PublicHeaderProps) {
  return (
    <header className="fixed top-0 z-50 w-full border-b bg-background/80 backdrop-blur-sm">
      <div className="container mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
        <Link className="flex items-center gap-2 font-bold text-lg" to="/">
          <Bot className="size-6 text-primary" />
          <span>Ticky Bot</span>
        </Link>
        {showAuthButtons && (
          <nav className="flex items-center gap-2">
            {isLoggedIn ? (
              <Button asChild size="sm">
                <Link to="/app">
                  Go to Dashboard
                  <ArrowRight />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild size="sm" variant="ghost">
                  <Link params={{ authView: "sign-in" }} to="/auth/$authView">
                    Sign In
                  </Link>
                </Button>
                <Button asChild size="sm">
                  <Link params={{ authView: "sign-up" }} to="/auth/$authView">
                    Get Started
                  </Link>
                </Button>
              </>
            )}
          </nav>
        )}
      </div>
    </header>
  );
}
