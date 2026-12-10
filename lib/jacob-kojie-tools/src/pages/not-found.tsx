import { useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";

export default function NotFound() {
  useEffect(() => {
    // Snapshot the existing robots directive so we can restore it on unmount.
    // Mutating-then-removing the shared meta tag (the previous behavior) deleted
    // the index.html "index, follow" directive entirely, leaving the SPA with
    // no robots tag after navigating away from a 404 — Lighthouse would then
    // flag the next page as "blocked from indexing".
    const INDEX_DIRECTIVE = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";
    let el = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const created = !el;
    const previous = el?.content ?? INDEX_DIRECTIVE;
    if (!el) {
      el = document.createElement("meta");
      el.name = "robots";
      document.head.appendChild(el);
    }
    el.content = "noindex, nofollow";
    return () => {
      if (!el) return;
      if (created) {
        el.remove();
      } else {
        el.content = previous;
      }
    };
  }, []);

  return (
    <div className="min-h-screen w-full flex items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md mx-4">
        <CardContent className="pt-6">
          <div className="flex mb-4 gap-2">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <h1 className="text-2xl font-bold text-gray-900">404 Page Not Found</h1>
          </div>

          <p className="mt-4 text-sm text-gray-600">
            Did you forget to add the page to the router?
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
