import { Card, CardContent } from "@/components/ui/card";
import { AlertCircle } from "lucide-react";
import { useEffect } from "react";

export default function NotFound() {
  useEffect(() => {
    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const previous = robots?.content;
    const meta = robots ?? Object.assign(document.createElement("meta"), { name: "robots" });
    meta.content = "noindex, follow";
    if (!robots) document.head.appendChild(meta);
    const canonical = document.querySelector('link[rel="canonical"]');
    canonical?.remove();
    const previousTitle = document.title;
    document.title = "Page not found | Guardian Posse";
    return () => {
      if (robots) robots.content = previous!;
      else meta.remove();
      if (canonical) document.head.appendChild(canonical);
      document.title = previousTitle;
    };
  }, []);
  return (
    <main className="min-h-screen w-full flex items-center justify-center bg-gray-50">
      <Card className="w-full max-w-md mx-4">
        <CardContent className="pt-6">
          <div className="flex mb-4 gap-2">
            <AlertCircle className="h-8 w-8 text-red-500" />
            <h1 className="text-2xl font-bold text-gray-900">404 Page Not Found</h1>
          </div>

          <p className="mt-4 text-sm text-gray-600">
            This address does not match a page. Check the URL or return to Guardian Posse.
          </p>
          <a className="mt-4 inline-block underline" href={import.meta.env.BASE_URL}>Return home</a>
        </CardContent>
      </Card>
    </main>
  );
}
