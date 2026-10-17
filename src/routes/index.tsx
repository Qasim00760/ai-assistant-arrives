import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import ReactMarkdown from "react-markdown";
import { Bell, Bot, LogOut, Send } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { N8N_API_KEY, N8N_WEBHOOK_URL } from "@/config";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI Assistant – Chat" },
      {
        name: "description",
        content:
          "Chat with your AI assistant to manage todos, reminders, meetings, emails and Slack messages.",
      },
      { property: "og:title", content: "AI Assistant – Chat" },
      { property: "og:description", content: "Chat with your AI assistant." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChatPage,
});

type Message = {
  id: number;
  role: string | null;
  content: string | null;
  channel: string | null;
  created_at: string | null;
};

type PendingMessage = {
  pendingId: string;
  content: string;
};

function ChatPage() {
  const navigate = useNavigate();
  const { session, loading: authLoading } = useAuth();
  const [userId, setUserId] = useState<string | null>(null);
  const [profileChecked, setProfileChecked] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [pending, setPending] = useState<PendingMessage[]>([]);
  const [waitingReply, setWaitingReply] = useState(false);
  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  // Auth guard
  useEffect(() => {
    if (!authLoading && !session) {
      navigate({ to: "/login", replace: true });
    }
  }, [authLoading, session, navigate]);

  // Load my user row; send to onboarding if not linked yet
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    supabase
      .from("users")
      .select("id")
      .eq("web_user_id", session.user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          toast.error("Could not load your profile");
          return;
        }
        if (!data) {
          navigate({ to: "/onboarding", replace: true });
          return;
        }
        setUserId(data.id);
        setProfileChecked(true);
      });
    return () => {
      cancelled = true;
    };
  }, [session, navigate]);

  // Load history
  useEffect(() => {
    if (!userId) return;
    supabase
      .from("messages")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: true })
      .then(({ data, error }) => {
        if (error) {
          toast.error("Could not load messages");
          return;
        }
        setMessages(data ?? []);
      });
  }, [userId]);

  // Realtime inserts
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`messages:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          const row = payload.new as Message;
          setMessages((prev) => (prev.some((m) => m.id === row.id) ? prev : [...prev, row]));
          if (row.role === "assistant") {
            setWaitingReply(false);
          }
          if (row.role === "user") {
            // The real user row arrived — drop the matching pending bubble.
            setPending((prev) => {
              const idx = prev.findIndex((p) => p.content === row.content);
              if (idx === -1) return prev;
              return [...prev.slice(0, idx), ...prev.slice(idx + 1)];
            });
          }
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  // Auto-scroll
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, pending, waitingReply]);

  const sendMessage = useCallback(
    async (e: FormEvent) => {
      e.preventDefault();
      const text = input.trim();
      if (!text || !session) return;
      setInput("");
      setPending((prev) => [...prev, { pendingId: crypto.randomUUID(), content: text }]);
      setWaitingReply(true);
      try {
        const res = await fetch(N8N_WEBHOOK_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key": N8N_API_KEY,
          },
          body: JSON.stringify({ web_user_id: session.user.id, message: text }),
        });
        if (!res.ok) {
          throw new Error(`Agent request failed (${res.status})`);
        }
      } catch (err) {
        setWaitingReply(false);
        setPending((prev) => prev.filter((p) => p.content !== text));
        toast.error(err instanceof Error ? err.message : "Could not reach the assistant");
      }
    },
    [input, session],
  );

  async function signOut() {
    await supabase.auth.signOut();
    navigate({ to: "/login", replace: true });
  }

  if (authLoading || !session || !profileChecked) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </main>
    );
  }

  return (
    <main className="flex h-screen flex-col bg-background">
      <header className="flex items-center justify-between border-b border-border px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Bot className="h-4 w-4" />
          </div>
          <h1 className="text-sm font-semibold text-foreground">AI Assistant</h1>
        </div>
        <button
          onClick={signOut}
          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </header>

      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto flex max-w-2xl flex-col gap-3">
          {messages.length === 0 && pending.length === 0 && (
            <div className="py-16 text-center">
              <p className="text-lg font-medium text-foreground">Hi! How can I help?</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Ask me to manage todos, reminders, meetings, emails or Slack messages.
              </p>
            </div>
          )}

          {messages.map((m) => (
            <MessageBubble key={m.id} message={m} />
          ))}

          {pending.map((p) => (
            <div key={p.pendingId} className="flex justify-end">
              <div className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground opacity-70">
                {p.content}
              </div>
            </div>
          ))}

          {waitingReply && (
            <div className="flex justify-start">
              <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-sm bg-muted px-4 py-3">
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:0ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:150ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-muted-foreground [animation-delay:300ms]" />
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      <form onSubmit={sendMessage} className="border-t border-border px-4 py-3">
        <div className="mx-auto flex max-w-2xl items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Message your assistant…"
            className="flex-1 rounded-full border border-input bg-card px-4 py-2.5 text-sm text-foreground outline-none focus:border-ring"
          />
          <button
            type="submit"
            disabled={!input.trim()}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
            aria-label="Send message"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </form>
    </main>
  );
}

function MessageBubble({ message }: { message: Message }) {
  if (message.role === "reminder") {
    return (
      <div className="flex justify-center">
        <div className="flex max-w-[85%] items-start gap-2.5 rounded-xl border border-border bg-card px-4 py-3 shadow-sm">
          <Bell className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div className="text-sm text-card-foreground">
            <ReactMarkdown
              components={{
                a: (props) => (
                  <a {...props} target="_blank" rel="noreferrer" className="text-primary underline" />
                ),
              }}
            >
              {message.content ?? ""}
            </ReactMarkdown>
          </div>
        </div>
      </div>
    );
  }

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[80%] whitespace-pre-wrap rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">
          {message.content}
        </div>
      </div>
    );
  }

  // assistant
  return (
    <div className="flex justify-start">
      <div className="max-w-[80%] rounded-2xl rounded-bl-sm bg-muted px-4 py-2.5 text-sm text-foreground [&_a]:text-primary [&_a]:underline [&_li]:ml-4 [&_li]:list-disc [&_p]:my-1 [&_strong]:font-semibold">
        <ReactMarkdown
          components={{
            a: (props) => <a {...props} target="_blank" rel="noreferrer" />,
          }}
        >
          {message.content ?? ""}
        </ReactMarkdown>
      </div>
    </div>
  );
}
