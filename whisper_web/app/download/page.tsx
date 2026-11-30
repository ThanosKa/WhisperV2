"use client";

import Link from "next/link";
import { Download, Smartphone, Monitor, Tablet } from "lucide-react";
import { useRedirectIfNotAuth } from "@/lib/auth";

export default function DownloadPage() {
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
      <div className="max-w-4xl mx-auto text-center">
        <h1 className="text-3xl font-bold text-ink mb-4">Download Whisper</h1>
        <p className="text-lg text-ink-muted mb-12">
          Use Whisper on various platforms
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          <div className="bg-surface rounded-lg border border-line p-8 hover:shadow-lg transition-shadow">
            <Monitor className="h-16 w-16 text-info mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-ink mb-2">Desktop</h3>
            <p className="text-ink-muted mb-6">Windows, macOS, Linux</p>
            <button className="w-full bg-info text-on-solid py-3 px-6 rounded-lg hover:bg-info-strong transition-colors">
              <Download className="h-5 w-5 inline mr-2" />
              Download Desktop
            </button>
          </div>

          <div className="bg-surface rounded-lg border border-line p-8 hover:shadow-lg transition-shadow">
            <Smartphone className="h-16 w-16 text-positive mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-ink mb-2">Mobile</h3>
            <p className="text-ink-muted mb-6">iOS, Android</p>
            <div className="space-y-3">
              <button className="w-full bg-ink text-on-solid py-3 px-6 rounded-lg hover:bg-ink-body transition-colors">
                App Store
              </button>
              <button className="w-full bg-positive text-on-solid py-3 px-6 rounded-lg hover:bg-positive-strong transition-colors">
                Google Play
              </button>
            </div>
          </div>

          <div className="bg-surface rounded-lg border border-line p-8 hover:shadow-lg transition-shadow">
            <Tablet className="h-16 w-16 text-violet mx-auto mb-4" />
            <h3 className="text-xl font-semibold text-ink mb-2">Tablet</h3>
            <p className="text-ink-muted mb-6">iPad, Android Tablet</p>
            <button className="w-full bg-violet text-on-solid py-3 px-6 rounded-lg hover:bg-violet-strong transition-colors">
              <Download className="h-5 w-5 inline mr-2" />
              Download Tablet
            </button>
          </div>
        </div>

        <div className="mt-12 p-6 bg-canvas rounded-lg">
          <h3 className="text-lg font-semibold text-ink mb-4">
            System Requirements
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-left">
            <div>
              <h4 className="font-medium text-ink mb-2">Windows</h4>
              <ul className="text-sm text-ink-muted space-y-1">
                <li>• Windows 10 or later</li>
                <li>• 4GB RAM</li>
                <li>• 100MB Storage</li>
              </ul>
            </div>
            <div>
              <h4 className="font-medium text-ink mb-2">macOS</h4>
              <ul className="text-sm text-ink-muted space-y-1">
                <li>• macOS 11.0 or later</li>
                <li>• 4GB RAM</li>
                <li>• 100MB Storage</li>
              </ul>
            </div>
            <div>
              <h4 className="font-medium text-ink mb-2">Mobile</h4>
              <ul className="text-sm text-ink-muted space-y-1">
                <li>• iOS 14.0 or later</li>
                <li>• Android 8.0 or later</li>
                <li>• 50MB Storage</li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-8 text-center">
          <p className="text-ink-muted">
            Having issues? Check out our{" "}
            <Link href="/help" className="text-info hover:text-info-strong">
              Help Center
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}
