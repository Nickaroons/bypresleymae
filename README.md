# bypresleymae

Portfolio site for Presley Mae, makeup artist ([@bypresleymae](https://www.instagram.com/bypresleymae/)).

- `/` — one public page: a responsive photo gallery (click a photo to view it large and flip through with arrows), plus Instagram and email links. Animations live in `src/app/globals.css` and are skipped for visitors who have "reduce motion" turned on.
- `/admin` — password-protected page for adding, reordering and removing the photos. Built for phone and laptop.


## Stack

- [Next.js 16](https://nextjs.org) (App Router, Cache Components) with React 19 and TypeScript
- Tailwind CSS 4
- `sharp` for image processing, `jose` for signed login sessions
- Photo storage: local disk in development, [Vercel Blob](https://vercel.com/docs/vercel-blob) in production
- Vitest for unit tests

Requires Node 22 or newer.

## Run it locally

```bash
npm install
```

```bash
cp .env.example .env.local
```

Fill in `ADMIN_PASSWORD` and `SESSION_SECRET` in `.env.local`, then:

```bash
npm run dev
```

Open http://localhost:3000 for the site and http://localhost:3000/admin to manage photos. Locally, photos are saved to `./.data` (git-ignored).

## Settings

| Variable | Required | What it does |
| --- | --- | --- |
| `ADMIN_PASSWORD` | yes | Password for `/admin`. Use a long passphrase. Changing it signs every device out. |
| `SESSION_SECRET` | yes | Signs login sessions. At least 32 characters: `openssl rand -base64 32`. |
| `BLOB_READ_WRITE_TOKEN` or `BLOB_STORE_ID` | in production | Store photos in Vercel Blob. Vercel sets one of these when a Blob store is connected; you never type it in. |
| `DATA_DIR` | no | Folder for photos when Blob isn't used. Defaults to `./.data`. |

If either required value is missing, the admin login stays closed.

## Deploying (Vercel)

1. Import this repository as a new project in Vercel. On the import screen, add the environment variables `ADMIN_PASSWORD` and `SESSION_SECRET`, then deploy.
2. In the new project's **Storage** tab, create a **Blob** store with **public** access and connect it to the project.
3. Redeploy (**Deployments → ⋯ → Redeploy**) so the site picks up the storage connection.

Until step 3 is done, `/admin` shows a notice that photo storage isn't connected and uploads are switched off.

Any host with a persistent disk also works without Blob: set `DATA_DIR` to a folder on that disk and run `npm run build` then `npm start`. Set `DATA_DIR` for the build as well as for the running server, otherwise the public page can show the photo list as it was at build time until the next change in the admin. Hosts without a persistent disk lose locally stored photos on every deploy.

## How it fits together

```
src/
  app/
    page.tsx              public page
    admin/                admin page, login, and all Server Actions (actions.ts)
    media/[file]/         serves images when they are stored on local disk
  components/             gallery, photo viewer and Instagram link
  lib/
    site.ts               name, tagline, Instagram URL, email
    auth.ts               password check and login sessions
    photos.ts             the photo library: list, add, remove, reorder
    image.ts              resize / convert uploads
    storage/              local-disk and Vercel Blob backends
test/
  fake-blob-server.mjs    stand-in for Vercel Blob used by the storage tests
```

- **Uploads** are shrunk in the browser first (so phone photos upload quickly), then the server rotates them upright, caps them at 2400px, converts to WebP and strips metadata such as GPS location.
- **The gallery** is a single ordered list stored next to the images. The public page is cached and refreshes the moment a change is made in the admin.
- **On Vercel Blob** the list is never overwritten in place, because reads of a public blob can be up to a minute stale. Each change is saved as a new numbered file (`manifests/0000000042.json`); the highest number is the current list, and a save that loses a race for a number starts again from the winner's list. The last 10 versions are kept. Details are at the top of `src/lib/storage/blob.ts`.
- **Login** is one shared password and a 30-day signed, http-only cookie. Every admin action re-checks the session on the server. Failed logins are rate-limited per server instance.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` / `npm start` | Production build / run it |
| `npm test` | Unit tests |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript checks |
