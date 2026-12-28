"use client";
import { ExternalLink } from "lucide-react";
import { Button } from "@whisper/ui/components/button";
import {
  Card,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@whisper/ui/components/card";

const POLICIES = [
  {
    title: "Privacy Policy",
    description:
      "Understand how we collect, use, and protect your personal information.",
    href: "https://www.app-whisper.com/privacy",
    action: "View Privacy Policy",
  },
  {
    title: "Terms of Service",
    description:
      "Understand your rights and responsibilities when using our platform.",
    href: "https://www.app-whisper.com/terms",
    action: "View Terms of Service",
  },
];

export default function DataPrivacyPage() {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {POLICIES.map((policy) => (
        <Card key={policy.href} className="gap-4 py-5">
          <CardHeader className="grow px-5">
            <CardTitle>
              <h2>{policy.title}</h2>
            </CardTitle>
            <CardDescription>{policy.description}</CardDescription>
          </CardHeader>
          <CardFooter className="px-5">
            <Button
              variant="secondary"
              className="w-full"
              href={policy.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {policy.action}
              <ExternalLink aria-hidden data-icon="inline-end" />
              <span className="sr-only">(opens in a new tab)</span>
            </Button>
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}
