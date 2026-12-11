"use client";

import { ExternalLink } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import {
  SettingsCard,
  SettingsPanel,
  useSettingsForm,
} from "../_kosmos/components/settings";
import { Avatar, AvatarFallback } from "../_kosmos/ui/avatar";
import { Badge } from "../_kosmos/ui/badge";
import { Button } from "../_kosmos/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "../_kosmos/ui/card";
import { CopyField } from "../_kosmos/ui/copy-field";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "../_kosmos/ui/field";
import { Input } from "../_kosmos/ui/input";
import { Switch } from "../_kosmos/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../_kosmos/ui/tabs";
import { profile } from "../whisper/data";
import { useWhisper, type SettingsTab } from "../whisper/store";

const tabs: { id: SettingsTab; label: string; heading: string }[] = [
  { id: "profile", label: "Personal Profile", heading: "Personal Settings" },
  { id: "privacy", label: "Data & Privacy", heading: "Data & Privacy" },
];

const PRICING_URL = "https://www.app-whisper.com/pricing";

function initialsOf(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return parts
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join("")
    .toUpperCase();
}

export function SettingsScreen({ tab }: { tab: SettingsTab }) {
  const { navigate, state, setDisplayName } = useWhisper();
  const displayName = state.displayName;
  const heading = tabs.find((item) => item.id === tab)?.heading;
  return (
    <div className="flex w-full max-w-4xl flex-col gap-4 p-6">
      <header className="flex flex-col gap-1">
        <p className="text-caption text-muted-foreground">Settings</p>
        <h1 className="text-title font-medium">{heading}</h1>
      </header>
      <Tabs
        value={tab}
        onValueChange={(value) =>
          navigate({ screen: "settings", tab: value as SettingsTab })
        }
        className="gap-6"
      >
        <TabsList aria-label="Settings">
          {tabs.map((item) => (
            <TabsTrigger key={item.id} value={item.id}>
              {item.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="profile">
          <ProfileTab
            displayName={displayName}
            onDisplayNameSaved={setDisplayName}
          />
        </TabsContent>
        <TabsContent value="privacy">
          <PrivacyTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Detail({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <dt className="text-small text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-body break-words text-foreground">
        {children}
      </dd>
    </div>
  );
}

function ProfileTab({
  displayName,
  onDisplayNameSaved,
}: {
  displayName: string;
  onDisplayNameSaved: (name: string) => void;
}) {
  const form = useSettingsForm({
    initial: { displayName },
    onSave: async ({ displayName: next }) => {
      await new Promise<void>((resolve) => setTimeout(resolve, 600));
      if (!next.trim())
        throw new Error("Enter a display name, then save again.");
      onDisplayNameSaved(next.trim());
      toast.success("Display name saved");
    },
  });
  const shownName = displayName || profile.email;

  return (
    <div className="flex flex-col gap-6">
      <Card className="gap-0 py-0">
        <CardHeader className="flex flex-wrap items-center gap-4 px-5 py-5">
          <Avatar size="lg" className="size-14 text-title">
            <AvatarFallback>{initialsOf(shownName)}</AvatarFallback>
          </Avatar>
          <div className="flex min-w-0 flex-1 basis-48 flex-col gap-0.5">
            <h2 className="text-title break-words">{shownName}</h2>
            <p className="text-small text-muted-foreground">
              Signed in with your Whisper web account.
            </p>
          </div>
          <Badge variant="success">Cloud authenticated</Badge>
        </CardHeader>
        <CardContent className="border-t border-border px-5 py-5">
          <dl className="grid grid-cols-1 gap-x-6 gap-y-5 sm:grid-cols-2">
            <Detail label="Display Name">{shownName}</Detail>
            <Detail label="Primary Email">{profile.email}</Detail>
            <Detail label="Account ID">
              <CopyField
                value={profile.accountId}
                label="account ID"
                aria-label="Account ID"
                className="font-mono"
              />
            </Detail>
            <Detail label="Current Plan">
              <span className="flex flex-wrap items-center gap-2">
                <Badge variant="blue">{profile.plan}</Badge>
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
            <Detail label="Sign-in Method">Whisper web account</Detail>
            <Detail label="Data Storage">
              Synced securely with Whisper services
            </Detail>
          </dl>
        </CardContent>
      </Card>

      <SettingsCard
        title="Display name"
        description="How your name appears in Whisper."
        dirty={form.dirty}
        state={form.state}
        error={form.error}
        saveLabel="Save"
        onSave={() => void form.save()}
        onReset={form.reset}
      >
        <Field>
          <FieldLabel>Display Name</FieldLabel>
          <Input
            autoComplete="name"
            value={form.values.displayName}
            onValueChange={(value) =>
              form.setValue({ key: "displayName", value })
            }
          />
        </Field>
      </SettingsCard>
    </div>
  );
}

const documents = [
  {
    title: "Privacy Policy",
    description:
      "Understand how we collect, use, and protect your personal information.",
    action: "View Privacy Policy",
    href: "https://www.app-whisper.com/privacy",
  },
  {
    title: "Terms of Service",
    description:
      "Understand your rights and responsibilities when using our platform.",
    action: "View Terms of Service",
    href: "https://www.app-whisper.com/terms",
  },
];

function PrivacyTab() {
  const { state, setErrorReports } = useWhisper();
  return (
    <div className="flex flex-col gap-6">
      <SettingsPanel
        title="Diagnostics"
        description="What Whisper sends to help fix problems."
      >
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel>Error reports</FieldLabel>
            <FieldDescription>
              Send crash and error reports to Whisper. Turn this off to stop
              sending them.
            </FieldDescription>
          </FieldContent>
          <Switch
            checked={state.errorReports}
            onCheckedChange={(on) => {
              setErrorReports(on);
              toast.success(on ? "Error reports on" : "Error reports off");
            }}
          />
        </Field>
      </SettingsPanel>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {documents.map((doc) => (
          <Card key={doc.title} className="gap-4 py-5">
            <CardHeader className="grow px-5">
              <CardTitle>
                <h2>{doc.title}</h2>
              </CardTitle>
              <CardDescription>{doc.description}</CardDescription>
            </CardHeader>
            <CardFooter className="px-5">
              <Button
                variant="secondary"
                href={doc.href}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full"
              >
                {doc.action}
                <ExternalLink aria-hidden data-icon="inline-end" />
                <span className="sr-only">(opens in a new tab)</span>
              </Button>
            </CardFooter>
          </Card>
        ))}
      </div>
    </div>
  );
}
