"use client";

import { HelpCircle, Book, MessageCircle, Mail } from "lucide-react";
import { useRedirectIfNotAuth } from "@/lib/auth";

export default function HelpPage() {
  const userInfo = useRedirectIfNotAuth();

  if (!userInfo) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-ink-muted mx-auto"></div>
          <p className="mt-4 text-ink-muted">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-ink mb-8">Help Center</h1>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <div className="bg-surface rounded-lg border border-line p-6">
            <div className="flex items-center mb-4">
              <Book className="h-6 w-6 text-info mr-3" />
              <h2 className="text-xl font-semibold text-ink">
                Getting Started
              </h2>
            </div>
            <p className="text-ink-muted mb-4">
              New to Whisper? Learn about basic features and setup methods.
            </p>
            <ul className="space-y-2 text-sm text-ink-muted">
              <li>• Setting up personalized contexts</li>
              <li>• Selecting presets and creating custom contexts</li>
              <li>• Checking activity records</li>
              <li>• Changing settings</li>
            </ul>
          </div>

          <div className="bg-surface rounded-lg border border-line p-6">
            <div className="flex items-center mb-4">
              <HelpCircle className="h-6 w-6 text-positive mr-3" />
              <h2 className="text-xl font-semibold text-ink">
                Frequently Asked Questions
              </h2>
            </div>
            <p className="text-ink-muted mb-4">
              Check out frequently asked questions and answers from other users.
            </p>
            <div className="space-y-3">
              <details className="text-sm">
                <summary className="font-medium text-ink-secondary cursor-pointer">
                  How do I change the context?
                </summary>
                <p className="text-ink-muted mt-2 pl-4">
                  On the Personalize page, select a preset or enter a custom
                  context, then click the Save button.
                </p>
              </details>
              <details className="text-sm">
                <summary className="font-medium text-ink-secondary cursor-pointer">
                  Where can I check my activity history?
                </summary>
                <p className="text-ink-muted mt-2 pl-4">
                  You can check your past activity records on the My Activity
                  page.
                </p>
              </details>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-surface rounded-lg border border-line p-6">
            <div className="flex items-center mb-4">
              <MessageCircle className="h-6 w-6 text-violet mr-3" />
              <h2 className="text-xl font-semibold text-ink">Community</h2>
            </div>
            <p className="text-ink-muted mb-4">
              Connect with other users and share tips.
            </p>
            <button className="text-info hover:text-info-strong text-sm font-medium">
              Join Community →
            </button>
          </div>

          <div className="bg-surface rounded-lg border border-line p-6">
            <div className="flex items-center mb-4">
              <Mail className="h-6 w-6 text-negative mr-3" />
              <h2 className="text-xl font-semibold text-ink">Contact Us</h2>
            </div>
            <p className="text-ink-muted mb-4">
              Couldn&apos;t find a solution? Contact us directly.
            </p>
            <button className="text-info hover:text-info-strong text-sm font-medium">
              Contact via Email →
            </button>
          </div>
        </div>

        <div className="mt-8 p-6 bg-info-wash rounded-lg">
          <h3 className="text-lg font-semibold text-ink mb-2">💡 Tip</h3>
          <p className="text-ink-secondary">
            Each context is optimized for different situations. Choose the
            appropriate preset for your work environment, or create your own
            custom context!
          </p>
        </div>
      </div>
    </div>
  );
}
