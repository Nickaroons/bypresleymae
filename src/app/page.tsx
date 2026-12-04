import { Gallery } from "@/components/gallery";
import { InstagramLink } from "@/components/instagram-link";
import { site } from "@/lib/site";

// Placeholder layout: structure and data wiring only, until the design lands.
export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 sm:px-6">
      <header className="flex items-center justify-between py-6 sm:py-10">
        <div>
          <h1 className="text-2xl font-medium tracking-tight sm:text-3xl">{site.name}</h1>
          <p className="text-sm text-neutral-500">{site.tagline}</p>
        </div>
        <InstagramLink className="-mr-2.5" />
      </header>

      <main className="flex-1">
        <Gallery />
      </main>

      <footer className="flex items-center justify-center py-10 text-sm text-neutral-500">
        <a
          href={site.instagramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-neutral-900"
        >
          {site.instagramHandle}
        </a>
      </footer>
    </div>
  );
}
