"use client";

import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function PrivacySettingsPage() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
      <Card className="flex flex-col">
        <CardHeader className="grow">
          <CardTitle className="text-lg">Privacy Policy</CardTitle>
          <CardDescription>
            Understand how we collect, use, and protect your personal
            information.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <Button
            variant="outline"
            className="w-full"
            href="https://www.app-whisper.com/privacy"
            target="_blank"
            rel="noopener noreferrer"
          >
            View Privacy Policy
            <ExternalLink className="ml-2 h-4 w-4" />
          </Button>
        </CardContent>
      </Card>

      <Card className="flex flex-col">
        <CardHeader className="grow">
          <CardTitle className="text-lg">Terms of Service</CardTitle>
          <CardDescription>
            Understand your rights and responsibilities when using our platform.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <Button
            variant="outline"
            className="w-full"
            href="https://www.app-whisper.com/terms"
            target="_blank"
            rel="noopener noreferrer"
          >
            View Terms of Service
            <ExternalLink className="ml-2 h-4 w-4" />
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
