import { Gallery } from "@/components/gallery";
import { InstagramLink } from "@/components/instagram-link";
import { site } from "@/lib/site";

const footerLinkClass =
  "py-2 underline-offset-4 transition-colors duration-200 hover:text-neutral-900 hover:underline";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 sm:px-6">
      <header className="fade-in relative py-8 text-center sm:py-12">
        <h1 className="text-2xl font-medium tracking-tight sm:text-3xl">{site.name}</h1>
        <p className="mt-1 text-sm text-neutral-500">{site.tagline}</p>
        <InstagramLink className="absolute top-1/2 right-0 -mr-2.5 -translate-y-1/2" />
      </header>

      <main className="flex-1">
        <Gallery />
      </main>

      <footer className="flex flex-col items-center py-8 text-sm text-neutral-500 sm:flex-row sm:justify-center sm:gap-8">
        <a href={`mailto:${site.email}`} className={footerLinkClass}>
          {site.email}
        </a>
        <a
          href={site.instagramUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={footerLinkClass}
        >
          {site.instagramHandle}
        </a>
      </footer>
    </div>
  );
}
