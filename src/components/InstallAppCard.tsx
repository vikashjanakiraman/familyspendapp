"use client";

import React, { useEffect, useState } from "react";
import { Download, Smartphone } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

export function InstallAppCard() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as unknown as { standalone?: boolean }).standalone);
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIos(/iphone|ipad|ipod/.test(ua));

    const handler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handler);
    return () => window.removeEventListener("beforeinstallprompt", handler);
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setDeferredPrompt(null);
    }
  };

  return (
    <section className="rounded-3xl border border-[#e2eae4] bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-100 text-green-800">
            <Smartphone className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Install FamilySpend on Your Phone
            </h2>
            {isStandalone ? (
              <p className="text-xs text-green-700 font-semibold">
                Running as an installed mobile app.
              </p>
            ) : isIos ? (
              <p className="text-xs text-slate-600">
                On iPhone/iPad Safari: tap the <strong>Share</strong> icon, then
                tap <strong>Add to Home Screen</strong>.
              </p>
            ) : (
              <p className="text-xs text-slate-600">
                Add FamilySpend to your home screen for one-tap full-screen
                access.
              </p>
            )}
          </div>
        </div>

        {!isStandalone && deferredPrompt && (
          <button
            type="button"
            onClick={handleInstall}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-green-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-green-800"
          >
            <Download className="h-4 w-4" /> Install App
          </button>
        )}
      </div>
    </section>
  );
}
