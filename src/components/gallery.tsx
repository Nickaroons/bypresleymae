import Image from "next/image";
import { getPhotos } from "@/lib/photos";

/** How many images sit above the fold and should load immediately. */
const EAGER_COUNT = 2;

export async function Gallery() {
  const photos = await getPhotos();

  if (photos.length === 0) {
    return <p className="py-24 text-center text-neutral-500">Photos coming soon.</p>;
  }

  return (
    <ul className="columns-2 gap-3 sm:gap-4 lg:columns-3">
      {photos.map((photo, index) => (
        <li key={photo.id} className="mb-3 break-inside-avoid sm:mb-4">
          <Image
            src={photo.url}
            alt={photo.alt}
            width={photo.width}
            height={photo.height}
            sizes="(min-width: 1024px) 33vw, 50vw"
            placeholder="blur"
            blurDataURL={photo.blurDataURL}
            loading={index < EAGER_COUNT ? "eager" : "lazy"}
            className="h-auto w-full"
          />
        </li>
      ))}
    </ul>
  );
}
