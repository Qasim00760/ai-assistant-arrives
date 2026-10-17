import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AI Assistant" },
      { name: "description", content: "AI Assistant – coming soon." },
      { property: "og:title", content: "AI Assistant" },
      { property: "og:description", content: "AI Assistant – coming soon." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <h1 className="text-3xl font-semibold text-foreground">AI Assistant – coming soon</h1>
    </main>
  );
}
