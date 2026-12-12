"use client";
import { ExternalLink } from "lucide-react";
import { Button } from "@whisper/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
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
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      {POLICIES.map((policy) => (
        <Card key={policy.href} className="flex flex-col">
          <CardHeader className="grow">
            <CardTitle className="text-lg">{policy.title}</CardTitle>
            <CardDescription>{policy.description}</CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <Button
              variant="outline"
              className="w-full"
              href={policy.href}
              target="_blank"
              rel="noopener noreferrer"
            >
              {policy.action}
              <ExternalLink className="ml-2 h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
