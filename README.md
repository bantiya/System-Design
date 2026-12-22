# System Design Study Reader

**Open the app:** [System Design Study Reader](https://bantiya.github.io/System-Design/) (GitHub Pages; available after deployment).

A static, responsive reader for the Markdown study files in this repository. The reader discovers top-level `.md` files (excluding `README.md`) and lets you switch between them. Each source stays unchanged: highlights, notes, and reading position are stored separately per document, with optional private cross-device sync through Supabase.

## Local development

Requirements: Node.js 20 or newer and npm.

```sh
npm ci
npm run dev
```

Vite serves the reader at the URL it prints. The app fetches the selected Markdown file from the same origin. Build and inspect the static site with:

```sh
npm run typecheck
npm test
npm run build
npm run preview
```

The production build is written to `dist/`. The Markdown sources are copied into that output by the Vite build hook. They are not transformed or edited in the repository. To add a document, add a top-level `.md` file and restart the dev server or rebuild; it will appear in the document selector automatically. `README.md` is excluded.

## Local annotations

Select text in the reader to open the highlight palette. Select a color to save immediately, or choose **Note** to add a note. Click a saved highlight to change its color or note, or delete it. The **Revision** view groups saved passages by section. Import accepts version 1 JSON exports, validates records, previews additions, skips duplicate UUIDs, and never overwrites an existing annotation. **Export** downloads versioned JSON; the revision view can also export readable Markdown.

Data is stored in IndexedDB. Anonymous data and each signed-in account use separate local databases. **Clear local data** removes the current local annotation set. Export before clearing if you want a backup.

## Optional Supabase sync

The reader works without Supabase configuration. To enable private cross-device sync:

1. Create a Supabase project on its free tier and run [`supabase/migrations/20261222000000_reader_annotations.sql`](./supabase/migrations/20261222000000_reader_annotations.sql) in the SQL editor.
2. In GitHub, create an OAuth App. Set its authorization callback URL to `https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback`. The reader asks for `read:user user:email`; it does not request repository access or write permissions.
3. In Supabase **Authentication → Providers → GitHub**, enter the OAuth App client ID and secret. Keep the client secret in Supabase provider settings; never put it in this repository.
4. In Supabase **Authentication → URL Configuration**, set the site URL to `https://bantiya.github.io/System-Design/`. Add that URL and the local Vite URL (usually `http://localhost:5173/System-Design/`) to the allowed redirect URLs.
5. Copy `.env.example` to `.env.local` for local development and fill in the project URL and public anon key. For Pages, add repository Actions variables named `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
6. Run the reader and choose **Sign in with GitHub**. On first sign-in, the reader asks whether to merge anonymous local annotations. Sync shows local, syncing, synced, offline, or error state.

The Supabase URL and anon key are public browser configuration. Row-level security is enabled by the migration and policies restrict reads and writes to `auth.uid()`. Do not use a service-role key in frontend configuration. Authentication and sync cannot be fully verified without a configured Supabase project and OAuth credentials.

## GitHub Pages deployment

The workflow at `.github/workflows/pages.yml` builds and deploys the repository to Pages when changes reach `main`, or when manually started. In repository **Settings → Pages**, select **GitHub Actions** as the build and deployment source. The Vite base path is set to `/System-Design/` for the repository Pages URL. The workflow can run without Supabase variables; sync stays disabled in that build.

This setup file does not itself enable Pages or publish the current branch. Once merged and pushed to `main`, the workflow can deploy. Verify the final URL and OAuth callback after deployment.

## Privacy and limitations

- GitHub Pages serves the reader and source Markdown publicly. Annotations are separate and private in Supabase under the provided RLS policies.
- No analytics, advertising, or tracking is included.
- The renderer supports standard Markdown, tables, fenced code blocks, links, and images. GitHub-only extensions such as Mermaid rendering, task-list checkbox behavior, and custom callouts are not implemented; raw HTML is disabled and sanitized output is used.
- Passage restoration uses exact quote, surrounding context, section, and saved offsets. Ambiguous passages are left unresolved and appear in Revision for manual reattachment or deletion.
- Cloud sync uses stable UUIDs, local tombstones for deletes, and conditional updates against the server revision. A detected concurrent edit appears in Revision with explicit choices to keep the device or account copy.
- Reading position sync uses per-account browser state and a conditional server update. A concurrent position update is reported as a sync issue; reloading pulls the latest server position.
- Browser testing with two accounts/devices, real offline reconnection, OAuth callbacks, and RLS denial checks require live credentials and are not represented as verified here.

## Backup and restore

Use **Export** to keep a versioned JSON backup. Use **Import** to preview and merge it later. Import skips existing UUIDs and does not replace existing records. Markdown export from Revision is intended as a readable study copy, not a round-trip backup.
