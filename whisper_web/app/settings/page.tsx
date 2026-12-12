"use client";
import { Avatar, AvatarFallback } from "@whisper/ui/components/avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@whisper/ui/components/card";
import { useSignedInUser } from "@/lib/signed-in-user";

const PRICING_URL = "https://www.app-whisper.com/pricing";

type ProfileDetail = { label: string; value: string; href?: string };

const initialsOf = (name: string) => {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const [first, second] = words;
  if (!first) return "?";
  if (second) return (first.charAt(0) + second.charAt(0)).toUpperCase();
  const firstLetter = first.match(/[a-zA-Z0-9]/)?.[0] ?? first.charAt(0);
  return firstLetter.toUpperCase();
};

const planName = (plan: string | null | undefined) => {
  const lower = (plan || "free").toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
};

function DetailRow({ detail }: { detail: ProfileDetail }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {detail.label}
      </p>
      {detail.href ? (
        <a
          href={detail.href}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-medium text-primary break-all cursor-pointer hover:underline"
        >
          {detail.value}
        </a>
      ) : (
        <p className="text-sm font-medium text-foreground break-all">
          {detail.value}
        </p>
      )}
    </div>
  );
}

export default function ProfileSettingsPage() {
  const user = useSignedInUser();
  const name = user.display_name.trim() || user.email;
  const details: ProfileDetail[] = [
    { label: "Display Name", value: name },
    { label: "Primary Email", value: user.email },
    { label: "Account ID", value: user.uid },
    { label: "Current Plan", value: planName(user.plan), href: PRICING_URL },
    { label: "Sign-in Method", value: "Whisper desktop app" },
    { label: "Data Storage", value: "On this computer" },
  ];

  return (
    <div className="space-y-8 max-w-5xl">
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16 border border-border">
              <AvatarFallback className="bg-avatar-fallback text-lg font-semibold uppercase text-on-solid">
                {initialsOf(name)}
              </AvatarFallback>
            </Avatar>
            <div>
              <CardTitle className="text-2xl">{name}</CardTitle>
              <CardDescription>
                Signed in through the Whisper desktop app.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="grid gap-6 border-t border-border pt-6 sm:grid-cols-2">
            {details.map((detail) => (
              <DetailRow key={detail.label} detail={detail} />
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
