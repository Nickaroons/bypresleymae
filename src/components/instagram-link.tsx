import { site } from "@/lib/site";
import { InstagramIcon } from "./instagram-icon";

export function InstagramLink({ className = "" }: { className?: string }) {
  return (
    <a
      href={site.instagramUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Presley Mae on Instagram (${site.instagramHandle})`}
      className={`inline-flex size-11 items-center justify-center rounded-full transition-opacity duration-300 hover:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current ${className}`}
    >
      <InstagramIcon className="size-6" />
    </a>
  );
}
