import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { MessageCircle } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/onboarding")({
  head: () => ({
    meta: [
      { title: "Set up your profile | AI Automation Agent" },
      { name: "description", content: "Set up your AI Automation Agent profile with your name and WhatsApp number." },
      { property: "og:title", content: "Set up your profile | AI Automation Agent" },
      { property: "og:description", content: "Set up your AI Automation Agent profile." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OnboardingPage,
});

function OnboardingPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const digits = phone.replace(/\D/g, "").replace(/^0+/, "");
    if (!name.trim()) {
      toast.error("Please enter your name");
      return;
    }
    if (!digits) {
      toast.error("Please enter a valid WhatsApp number");
      return;
    }
    setBusy(true);
    try {
      const { error } = await supabase.rpc("link_my_account", {
        p_name: name.trim(),
        p_phone: digits,
      });
      if (error) throw error;
      navigate({ to: "/", replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save your profile");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-lg">
        <div className="mb-6 flex flex-col items-center gap-3 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <MessageCircle className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-semibold text-card-foreground">Set up your profile</h1>
          <p className="text-sm text-muted-foreground">
            Add your name and WhatsApp number. Your chat history is linked to this number.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          <input
            type="text"
            required
            placeholder="Full name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-ring"
          />
          <input
            type="tel"
            required
            placeholder="WhatsApp number, e.g. 923001234567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-ring"
          />
          <p className="text-xs text-muted-foreground">
            Digits only, with country code. Leave out "+" and the leading "0".
          </p>
          <button
            type="submit"
            disabled={busy}
            className="mt-1 w-full rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
          >
            {busy ? "Saving…" : "Continue"}
          </button>
        </form>
      </div>
    </main>
  );
}
