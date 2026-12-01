# 7. Architecture

## 7.1 Components

```
consumer (Majordome Worker, Node service)
   │  renderMail(theme, content)
   ▼
src/render-mail.ts ──► src/html/   layout + one module per block, inline styles, <style> for dark and phone
                   └─► src/text.ts  text part from the same blocks
src/theme.ts  defineTheme: validation, defaults, contrast (src/contrast.ts), freeze
src/i18n.ts   fixed strings per lang (fallback lead, "Code", button separator)
src/themes/   built-in themes, one file each
src/samples.ts sample mails for preview and tests
scripts/preview.ts    writes preview/ and drives headless Chromium for PNGs   (Node only)
scripts/send-test.ts  POSTs one rendered mail to Resend                       (Node only)
```

M3 adds:

```
templates/<project>/<id>.json   the registry, data only
scripts/build-templates.ts      JSON files → src/templates/<project>.ts, --verify   (Node only)
src/render-template.ts          renderTemplate: checks, when, placeholders → renderMail   (runtime, pure)
src/templates/<project>.ts      generated typed modules, exported as mail-kit/templates/*
studio/                         the local studio (Node only, never in dist/)
  types.ts                      frozen studio interfaces: Route, StudioContext, ScanResult, store API (T17)
  server.ts                     node:http on 127.0.0.1, the guard, the route registry, /studio.css and /app.js at fixed paths
  guard.ts                      Host, Origin, content type and size checks (T17b)
  routes/                       one file per route group: templates.ts render.ts ship.ts list.ts editor.ts
  scan.ts                       usage scan (F10.4 to F10.6)
  ship.ts                       temporary worktree, commit, push, gh pr create (F12)
  store.ts                      read, validate, write template files with hash checks
  views/                        server-rendered html: list.ts editor.ts new.ts layout.ts
  public/app.js                 the editor and live viewer, plain browser JavaScript, no framework
  public/studio.css             built by the Tailwind CLI from studio/styles/input.css (Basecoat + theme.css); git-ignored, built by `prestudio` and the tests' global setup
```

The studio is a dev tool of this repository: it imports `src/` directly (Node runs
TypeScript), so the viewer renders with the same code as a consumer. Its browser
JavaScript only edits the form and calls `POST /api/render`; rendering never runs in the
browser. The consumer sends the returned strings with its own sender. `src/` never imports
`scripts/`, Node built-ins or any package, so `dist/` runs in `workerd` and Node.

## 7.2 Technical choices

| Area | Choice | Version (source, date) | Reason |
| --- | --- | --- | --- |
| Language | TypeScript, ES2022 modules, `strict` | 7.0.2 (npm, 27 Nov 2026, `decisions/T0.md`) | Typed themes and blocks catch errors in the consumer's editor. |
| Html building | Template strings with one `escape` function, no library | — | Zero dependency, runs in Workers; MJML needs Node and is large; React Email needs React, which Majordome does not use. |
| Tests | Vitest; `@cloudflare/vitest-plugin` for the Worker fixture | vitest 5.1.2, @cloudflare/vitest-plugin 1.9.2 (npm, 27 Nov 2026; `@cloudflare/vitest-pool-workers` is deprecated in its favour) | Majordome already uses both, so the fixture matches its setup. |
| Lint and format | Biome | 2.6.9 (npm, 27 Nov 2026) | Same as Majordome's app. |
| Screenshots | Playwright's `chromium-headless-shell`, or `$CCS_TEST_CHROME` | playwright-core 1.65.1 (npm, 27 Nov 2026); the browser context sets `colorScheme`, which overrides the shell's flag (`decisions/T0.md`) | Headless, never Google Chrome (`rules/tools/browser.md`). |
| Image diff | `pixelmatch` + `pngjs`, dev dependencies only | pixelmatch 8.0.0, pngjs 7.0.0 (npm, 27 Nov 2026) | F2.7 compares renders with the mockups. |
| Studio server | `node:http` on Node 24, no framework | Node 24.22.0 on the Mac (1 Dec 2026) | A handful of JSON routes; no new runtime dependency to review (decision 17). |
| Studio look | Basecoat over Tailwind CSS, with `frontend/theme.css` of `claude-memory` copied unchanged | basecoat-css 1.3.0, tailwindcss and @tailwindcss/cli 4.3.5 (npm, 1 Dec 2026), dev dependencies | `rules/code/frontend.md`: a page rendered by a server, without React, uses Basecoat. The built CSS is not committed (Tailwind emits only the classes it finds, so every view task would change it): `npm run studio` builds it first, in under a second. |
| Distribution | Git tag on GitHub; `dist/` only in the tagged commit, a detached child of `main` whose tag alone is pushed (`main` never holds `dist/`, `decisions/T6.md` D2) | — | No registry account, no install script in the consumer (decision 3, open question 1). |

## 7.3 Repository layout

```
mail-kit/
  spec/                 this specification
  src/                  runtime code, no Node import
    types.ts            frozen interfaces (T0)
    index.ts            public exports (T0)
    theme.ts contrast.ts i18n.ts
    html/               layout.ts and one file per block
    text.ts render-mail.ts escape.ts
    themes/             majordome.ts dream-studio.ts, one per built-in theme
    samples.ts
    render-template.ts  renderTemplate (M3)
    templates/          generated modules, one per project (M3)
  scripts/              preview.ts send-test.ts release.ts build-templates.ts (Node only)
  templates/            the registry, <project>/<id>.json (M3)
  studio/               the local studio (M3), Node only, excluded from dist/
  assets/               logo PNGs and fonts for the preview, per theme, with SHA-256 in README.md
  test/                 unit tests; consumers/worker and consumers/node fixtures; lint rules for F4
  dist/                 built output, committed at each tag only (release.ts)
  preview/              generated, ignored by git
  CHANGELOG.md  CLAUDE.md  README.md  package.json
```

## 7.4 External services

- **Resend** (F8 only): `POST https://api.resend.com/emails` with a Bearer key, the same
  call as Majordome's `src/mail/resend.ts`. Down → the test send fails with its status;
  rendering is unaffected.
- **GitHub**: hosts the repository and the tags consumers install. Down → consumers
  keep their installed version.
- **GitHub through `gh`** (F12 only): the studio's ship pushes a branch and opens a draft
  pull request with the owner's own `gh` sign-in. Down → the ship fails with its step
  (F12.3); editing and saving still work.
- **The consumer's domain** serves its logo PNG and web fonts (decision 5). Down → the
  logo shows its empty `alt` and the fonts fall back; the mail stays readable.
