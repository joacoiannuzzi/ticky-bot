import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BarChart3,
  Bot,
  MessageSquare,
  Sparkles,
  Ticket,
  Zap,
} from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const Route = createFileRoute("/")({
  component: LandingPage,
});

const FEATURES = [
  {
    icon: Sparkles,
    title: "AI-Powered Tickets",
    description:
      "Our AI reads your Slack conversations, pulls context from your GitHub repos, and creates well-structured Jira tickets with the right details.",
  },
  {
    icon: Zap,
    title: "Seamless Integrations",
    description:
      "Connects directly with Slack, Jira, and GitHub. No context switching — everything happens where your team already works.",
  },
  {
    icon: BarChart3,
    title: "Usage Analytics",
    description:
      "Track ticket creation, monitor AI usage, and get insights into your team's workflow through a comprehensive dashboard.",
  },
] as const;

const STEPS = [
  {
    step: 1,
    icon: MessageSquare,
    title: "Mention the bot",
    description:
      "Tag @Ticky Bot in any Slack conversation where a task comes up.",
  },
  {
    step: 2,
    icon: Bot,
    title: "AI extracts details",
    description:
      "Ticky reads the conversation and your GitHub repos to identify the summary, description, and relevant context.",
  },
  {
    step: 3,
    icon: Ticket,
    title: "Ticket created",
    description:
      "A well-structured Jira ticket is created instantly — no forms, no copy-pasting.",
  },
] as const;

function LandingPage() {
  const { session } = Route.useRouteContext();

  return (
    <div className="flex min-h-svh flex-col overflow-y-auto">
      <PublicHeader isLoggedIn={!!session} />
      <main className="flex-1 pt-14">
        <HeroSection />
        <FeaturesSection />
        <HowItWorksSection />
        <CTASection />
      </main>
      <Footer />
    </div>
  );
}

function HeroSection() {
  const { session } = Route.useRouteContext();

  return (
    <section className="container mx-auto max-w-5xl px-4 py-24 text-center md:py-32">
      <Badge className="mb-6" variant="secondary">
        AI-Powered Ticket Creation
      </Badge>
      <h1 className="mx-auto max-w-3xl font-bold text-4xl tracking-tight md:text-5xl lg:text-6xl">
        Turn Slack conversations into Jira tickets{" "}
        <span className="text-primary">instantly</span>
      </h1>
      <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground md:text-xl">
        Ticky Bot listens to your Slack channels, uses AI with GitHub context to
        extract ticket details, and creates well-structured Jira issues — all
        without leaving Slack.
      </p>
      <div className="mt-10 flex items-center justify-center gap-4">
        {session ? (
          <Button asChild size="lg">
            <Link to="/app">
              Go to Dashboard
              <ArrowRight />
            </Link>
          </Button>
        ) : (
          <>
            <Button asChild size="lg">
              <Link params={{ authView: "sign-up" }} to="/auth/$authView">
                Get Started
                <ArrowRight />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link params={{ authView: "sign-in" }} to="/auth/$authView">
                Sign In
              </Link>
            </Button>
          </>
        )}
      </div>
    </section>
  );
}

function FeaturesSection() {
  return (
    <section className="border-t bg-muted/30 py-20">
      <div className="container mx-auto max-w-5xl px-4">
        <h2 className="mb-12 text-center font-bold text-3xl tracking-tight">
          Everything you need
        </h2>
        <div className="grid gap-6 md:grid-cols-3">
          {FEATURES.map((feature) => (
            <Card key={feature.title}>
              <CardHeader>
                <feature.icon className="mb-2 size-8 text-primary" />
                <CardTitle>{feature.title}</CardTitle>
                <CardDescription>{feature.description}</CardDescription>
              </CardHeader>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}

function HowItWorksSection() {
  return (
    <section className="py-20">
      <div className="container mx-auto max-w-5xl px-4">
        <h2 className="mb-12 text-center font-bold text-3xl tracking-tight">
          How it works
        </h2>
        <div className="grid gap-8 md:grid-cols-3">
          {STEPS.map((step) => (
            <div
              className="flex flex-col items-center text-center"
              key={step.step}
            >
              <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-primary/10">
                <step.icon className="size-7 text-primary" />
              </div>
              <Badge className="mb-3" variant="outline">
                Step {step.step}
              </Badge>
              <h3 className="mb-2 font-semibold text-lg">{step.title}</h3>
              <p className="text-muted-foreground text-sm">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function CTASection() {
  const { session } = Route.useRouteContext();

  return (
    <section className="border-t bg-muted/30 py-20">
      <div className="container mx-auto max-w-5xl px-4 text-center">
        <h2 className="mb-4 font-bold text-3xl tracking-tight">
          Ready to streamline your workflow?
        </h2>
        <p className="mx-auto mb-8 max-w-xl text-lg text-muted-foreground">
          Stop manually creating tickets. Let Ticky Bot handle it while your
          team focuses on what matters.
        </p>
        <Button asChild size="lg">
          {session ? (
            <Link to="/app">
              Go to Dashboard
              <ArrowRight />
            </Link>
          ) : (
            <Link params={{ authView: "sign-up" }} to="/auth/$authView">
              Get Started for Free
              <ArrowRight />
            </Link>
          )}
        </Button>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t py-8">
      <div className="container mx-auto max-w-5xl px-4 text-center">
        <p className="text-muted-foreground text-sm">
          &copy; {new Date().getFullYear()} Ticky Bot. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
