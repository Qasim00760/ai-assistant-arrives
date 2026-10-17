import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { N8N_WEBHOOK_URL } from "@/config";

export const sendToAgent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: { message: string }) => {
    if (typeof input?.message !== "string" || !input.message.trim()) {
      throw new Error("message is required");
    }
    return { message: input.message };
  })
  .handler(async ({ data, context }) => {
    const apiKey = process.env["N8N_API_KEY"];
    if (!apiKey) throw new Error("N8N_API_KEY is not configured");

    const res = await fetch(N8N_WEBHOOK_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": apiKey },
      body: JSON.stringify({ web_user_id: context.userId, message: data.message }),
    });
    const text = await res.text();
    if (!res.ok) {
      console.error("n8n error", res.status, text);
      throw new Error(`Agent request failed (${res.status})`);
    }
    try {
      return { ok: true, response: text ? (JSON.parse(text) as Record<string, string | number | boolean | null>) : null };
    } catch {
      return { ok: true, response: text };
    }
  });
