<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project notes

- Read `README.md` first: it maps the code and explains storage, uploads and login.
- Cache Components is on. The public gallery is cached with the `photos` tag (`src/lib/photos.ts`); every mutation must call `updateTag(PHOTOS_TAG)`.
- Every Server Action in `src/app/admin/actions.ts` must call `requireAdmin()` itself and validate its arguments.
- The page design is a placeholder awaiting the real design. Keep copy and links in `src/lib/site.ts`.
- Before finishing a change: `npm run lint && npm run typecheck && npm test && npm run build`.
