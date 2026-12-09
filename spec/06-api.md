# 6. API

mail-kit has no public HTTP API. Its interface is the package's exports and its npm
scripts; the studio's local endpoints (section 6.3) serve only its own page. The
signatures below are frozen in T0 (`src/types.ts`, `src/index.ts`).

## 6.1 Package exports

| Export | Signature | Errors |
| --- | --- | --- |
| `mail-kit` → `defineTheme` | `(input: ThemeInput) => Theme` | `ThemeError { path: string; message: string }` (F1) |
| `mail-kit` → `renderMail` | `(theme: Theme, content: MailContent) => RenderedMail` | `ContentError { blockIndex?: number; field: string; message: string }` (F2, F4.8: `field` `html` when the html passes 100,000 bytes); `ThemeError` with `path` `theme` for a theme `defineTheme` did not return (F1.8) |
| `mail-kit` → `renderText` | `(theme: Theme, content: MailContent) => string` | the same `ContentError` and `ThemeError` as `renderMail`, from the same content checks (F2.12); exported for tests |
| `mail-kit` → types | `Theme`, `ThemeInput`, `MailContent`, `Block`, `Inline`, `RenderedMail`, `ThemeError`, `ContentError`, `VERSION` | — |
| `mail-kit/themes/majordome` | `export const majordome: Theme` | — |
| `mail-kit/themes/majordome` (T29) | `export const majordomeEn: Theme` (id `majordome`, `lang` `en`, English footer), `export const majordomeEnInput: ThemeInput` | — |
| `mail-kit/themes/dream-studio` | `export const dreamStudio: Theme` | — |
| `mail-kit/themes/index` (T29) | `builtInThemeFor(id: BuiltInThemeId, lang: Lang): Theme \| undefined`: the built-in theme of that id whose `lang` matches (`majordome` fr, `majordome` en, `dream-studio` en); `builtInThemes` is unchanged | — |
| `mail-kit` → `renderTemplate` (M3) | `(theme: Theme, template: Template, values: Record<string, string>) => RenderedMail` | `ContentError` with `field` `values.<name>` (F9.3) or `theme` (F9.5: another theme id, or a theme whose `lang` differs from the template's), and every error of `renderMail` |
| `mail-kit` → types (M3) | `Template`, `TemplateBlock`, `TemplateVariable` | — |
| `mail-kit/templates/<project>` (M3) | `export const <camelCaseId>: Template` per template, `export const templates: readonly Template[]` | — |
| `mail-kit/samples` | `export const samples: Record<"magic-link" \| "code" \| "notice", (lang) => MailContent>` | — |

`renderMail` is synchronous and pure: no I/O, no clock, no randomness (F2.8).

Majordome's use, for the hand-off:

```ts
import { renderMail } from "mail-kit";
import { majordome } from "mail-kit/themes/majordome";

const { subject, html, text } = renderMail(majordome, {
  subject: "Votre lien de connexion Majordome",
  preheader: "Valable 15 minutes, une seule fois.",
  blocks: [
    { type: "heading", text: "Votre lien de connexion" },
    { type: "paragraph", content: "Bonjour, touchez le bouton pour ouvrir votre espace Majordome." },
    { type: "button", label: "Me connecter", url },
    { type: "note", content: "Le lien est valable 15 minutes et ne sert qu'une fois. Vous n'avez rien demandé ? Ignorez cet e-mail, rien ne sera créé." },
  ],
});
```

## 6.2 Commands

| Command | Input | Output | Errors |
| --- | --- | --- | --- |
| `npm run preview` | — | `preview/` (F5) | exit 1 with the install command when no headless Chromium |
| `npm run send-test -- --theme <id> --sample <name> --to <address> [--lang fr\|en] [--allow-any]` (`--lang` defaults to `fr`) | `RESEND_API_KEY`, `MAIL_KIT_TEST_FROM` and `MAIL_KIT_TEST_MAILBOXES` (the allow-list: Claude-owned addresses, comma-separated, case-insensitive; empty refuses every `--to` unless `--allow-any`) in the environment | the Resend message id | exit 2 on an unknown option, a missing input, a malformed `RESEND_API_KEY` (the key is never printed), an unknown theme, sample or `--lang`, or a `--to` outside the allow-list without `--allow-any`, never printing the value given (F8.7); exit 1 on a non-2xx answer, with the status only (F8) |
| `node scripts/build-templates.ts [--verify]` (M3) | `templates/**/*.json` | `src/templates/<project>.ts`; `--verify` writes nothing | exit 1 naming the file and field (F9.8), or the stale module (F9.6) |
| `npm run studio [-- --port <n>] [--strict-port]` (M3) | `MAIL_KIT_STUDIO_ROOTS` (optional, F10.4) | prints `http://127.0.0.1:<port>/`; runs until stopped | exit 2 on an unknown option; exit 1 when no port from `<n>` to `<n>+20` is free, or when `<n>` itself is taken with `--strict-port` |
| `npm run install-mac` | the main checkout on the default branch | the launchd agent `local.mail-kit-studio` (RunAtLoad, KeepAlive), which runs `scripts/install-mac.sh run`: the studio on `127.0.0.1:4870` with `--strict-port`, log in `~/Library/Logs/mail-kit-studio.log` | exit 1 when the studio does not answer within 30 seconds |

## 6.3 Studio endpoints (M3)

Served by `studio/server.ts` on `127.0.0.1` only. Every request must carry `Host`
`127.0.0.1:<port>` or `localhost:<port>` (else 421); every non-GET request must carry
`Origin` equal to the studio's own origin and `Content-Type: application/json` (else
403). Bodies are at most 512 KB (else 413). Errors answer
`{ "error": { "code", "message", "field"? } }`. A 422 or 500 `invalid_template` adds
`errors` (the `TemplateCheckError` list); a failed ship adds `step`, `output` and, when a
commit was kept, `branch` (decision log T17, D5). A `<project>` or `<id>` outside section
4.5's name patterns answers 400 `invalid_path` before any file is read. A template file
under `templates/` that fails `checkTemplate` answers 500 `invalid_template` with its
`errors` on every route that reads it: `GET /`, `GET /api/templates`, `POST /api/scan`
(the whole list) and `GET /api/templates/<project>/<id>` (that file).

| Method and path | Body | Answer |
| --- | --- | --- |
| `GET /` and `GET /t/<project>/<id>`, `GET /new` | — | The studio's html pages (server-rendered shell, `studio/public/app.js` for the editor) |
| `GET /api/templates` | — | `{ projects: [{ id, templates: [{ id, name, theme, lang, variables, changed, usedBy }] }], codeMails, otherSenders, roots, warnings, scannedAt }`: `variables` is the count of declared variables, `usedBy` the consumer folder names, `codeMails` a flat list of `{ repository, file, line, subject }` (`subject` may be null), `warnings` the unreadable repositories and the 5,000-file cap, `scannedAt` null before the first scan |
| `POST /api/scan` | `{}` | The same shape, after a new usage scan (F10.4) |
| `GET /api/templates/<project>/<id>` | — | `{ template, hash }` (`hash`: SHA-256 of the file's bytes); 404 `not_found` when the file does not exist |
| `POST /api/render` | `{ template, values? }` (`values` default to the samples) | `{ subject, html, text, bytes, contrast: [{ pair, ratio }], errors: [{ blockIndex?, field, message }], viewer: { light, dark } | null }`: `viewer` holds the light and dark viewer documents, null when nothing rendered (decision log T23, D2); never 4xx for a content error, it is in `errors`; 400 `invalid_body` only for a body renderTemplate cannot walk: `blocks` not a list of objects, `variables` not a list of `{ name, sample }`, `values` not names to strings, `subject` not a string, or `preheader` or `footerReason` present and not a string (decision log T28, D4) |
| `PUT /api/templates/<project>/<id>` | `{ template, hash? }` (`hash` absent for a new file) | 200 `{ hash }`; 400 `invalid_body` when the body is not an object or `hash` is not a lowercase hex SHA-256; 409 `conflict` when `hash` differs from the file on disk or a new id exists; 422 `invalid_template` with `errors` when `checkTemplate` refuses it (F9.8) or its project's module cannot be built (the file is then put back). The server enforces only `checkTemplate` and the build: a render error (a `javascript:` URL in a block, a refused sample) does not stop a save, since a `url` may hold a placeholder (decision log T18); the editor disables Save instead (F11.2), and `renderMail` refuses that URL at every render |
| `DELETE /api/templates/<project>/<id>` | `{ hash, confirm: "<id>" }` | 204; 400 `invalid_body` when the body is not an object, `hash` is missing or malformed, or `confirm` is not the id; 404 `not_found` when the file does not exist; 409 `in_use` with `usedBy` when a project uses it (F11.7, from the last scan); 409 `conflict` when the hash differs; 422 `invalid_template` when the module cannot be rebuilt (the file is put back) |
| `GET /api/ship` | — | `{ files: string[] }`: the changed template files and modules |
| `POST /api/ship` | `{ files: string[] }` (must equal `GET /api/ship`'s list) | `{ branch, url, notice }` (`notice`: the release text of F12.4); 400 `invalid_body` when the body is not `{ files: string[] }`; 409 `conflict` when `files` differs from the changed files, 409 `nothing_to_ship` when no template file has changed, 409 `ship_running` while another ship of the same checkout runs (decision log T24, D4); or 500 `{ error: { code: "ship_failed", step, output, branch? } }` (F12.3) |
