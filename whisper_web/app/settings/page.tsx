"use client";
import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { Avatar, AvatarFallback } from "@whisper/ui/components/avatar";
import { Badge } from "@whisper/ui/components/badge";
import { Card, CardContent, CardHeader } from "@whisper/ui/components/card";
import { AppearanceCard } from "@/components/settings/appearance-card";
import { useSignedInUser, type SignedInUser } from "@/lib/signed-in-user";
import { initialsOf, userName } from "@/lib/user-name";
import { PLAN_LABELS, planOf } from "@desktop/shared/plan";

const PRICING_URL = "https://www.app-whisper.com/pricing";

const planLabel = (user: SignedInUser) => {
  const plan = planOf({ profile: user });
  return plan ? PLAN_LABELS[plan.name] : "Unknown";
};

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <dt className="text-small text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-body wrap-anywhere text-foreground">
        {children}
      </dd>
    </div>
  );
}

export default function ProfileSettingsPage() {
  const user = useSignedInUser();
  const name = userName(user);

  return (
    <>
      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-wrap items-center gap-4 px-5 py-5">
          <Avatar size="lg" className="size-14 text-title">
            <AvatarFallback>{initialsOf(name).join("")}</AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
            <h2 className="text-title wrap-anywhere text-foreground">{name}</h2>
            <p className="text-small text-muted-foreground">
              Signed in through the Whisper desktop app.
            </p>
          </div>
        </CardHeader>
        <CardContent className="border-t border-border px-5 py-5">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <Detail label="Display Name">{name}</Detail>
            <Detail label="Primary Email">
              {user.email.trim() || "Not set"}
            </Detail>
            <Detail label="Account ID">
              <span className="font-mono text-small">{user.uid}</span>
            </Detail>
            <Detail label="Current Plan">
              <span className="flex flex-wrap items-center gap-2">
                <Badge variant="blue">{planLabel(user)}</Badge>
                <a
                  href={PRICING_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-body font-medium text-foreground underline decoration-foreground/40 underline-offset-4 transition-[text-decoration-color] hover:decoration-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  See plans
                  <ExternalLink aria-hidden className="size-3.5" />
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              </span>
            </Detail>
            <Detail label="Sign-in Method">Whisper desktop app</Detail>
            <Detail label="Data Storage">On this computer</Detail>
          </dl>
        </CardContent>
      </Card>
      <AppearanceCard />
    </>
  );
}
