# 4. Data model

mail-kit stores nothing: no database, no file written at run time. Only the studio (M3,
a local dev tool, never part of `dist/`) writes files: the templates of section 4.5. Its "data" are the
TypeScript types below, frozen in T0 (`src/types.ts`). Every consumer owns its themes and
contents; mail-kit owns the built-in themes.

## 4.1 Theme

| Field | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | string | required, `^[a-z0-9-]{2,40}$` | Name of the theme (`majordome`). |
| `wordmark` | string | required, 1 to 40 characters | Text beside the logo in the banner. |
| `wordmarkSpacing` | number | 0 to 6, default 0 | Letter spacing of the wordmark, in px. |
| `logo` | `{ url, width, height }` or absent | `url` absolute `https:`, `.png`/`.jpg`/`.jpeg`; `width` 16 to 200; `height` 16 to 80 | Logo shown left of the wordmark; the file is twice the display size. |
| `lang` | `"fr"` or `"en"` | default `"en"` | `<html lang>`, the fixed strings (fallback link lead, text-part labels), French spacing. |
| `colors.brand` | hex | required | Banner background. |
| `colors.onBrand` | hex | required, 4.5:1 on `brand` | Wordmark colour. |
| `colors.accent` | hex | required | Accent rule, button, note border. |
| `colors.onAccent` | hex | required, 4.5:1 on `accent` | Button label. |
| `colors.canvas` | hex | required | Background behind the card. |
| `colors.card` | hex | required | Card background. |
| `colors.text` | hex | required, 4.5:1 on `card` | Headings, code. |
| `colors.textSoft` | hex | required, 4.5:1 on `card` | Paragraphs, notes. |
| `colors.muted` | hex | required, 4.5:1 on `card` | Fallback link lead, small text. |
| `colors.subtle` | hex | required | Fill of code and note blocks; `text` and `textSoft` 4.5:1 on it. |
| `colors.link` | hex | required, 4.5:1 on `card` | Links in the card; a link inside a note takes the note's own text colour instead (`textSoft`, `dark.text` in dark mode), underlined, since those are checked on `subtle` (F4.9). |
| `colors.footerText` | hex | required, 4.5:1 on `canvas` | Footer text and link. |
| `dark.canvas`, `dark.card`, `dark.text`, `dark.textSoft`, `dark.muted`, `dark.subtle`, `dark.link` | hex | required, same contrast rules; `dark.muted` also 4.5:1 on `dark.canvas`, since it colours the footer in dark mode | The same roles under `prefers-color-scheme: dark`. Brand, accent and their "on" colours stay, so `onAccent` on `accent` is checked once. |
| `fonts.display` | string | required, ends in a generic family; no `&`, control character, `;`, `{`, `}`, `<`, `>` or `\` (F1.7, also `fonts.text` and `webFonts[].family`) | Heading and wordmark stack. |
| `fonts.displayWeight` | 400, 600 or 700 | default 700 | Heading weight. |
| `fonts.text` | string | required, ends in a generic family | Body stack. |
| `webFonts` | `{ family, url, weight }[]` | optional; `url` absolute `https:` `.woff2`; at most 4 | `@font-face` rules; clients without web fonts use the stack. |
| `buttonRadius` | number | 0 to 999, default 8 | Button corner radius in px (999 = pill). |
| `footer.reason` | string | required, 1 to 300 characters | Why the recipient gets the mail. |
| `footer.legal` | string | required, 1 to 200 characters | Sender name and site, or company line. |
| `footer.link` | `{ label, url }` or absent | `url` absolute `https:` | One link, such as the privacy page. |

- Owner: the consumer (or mail-kit for a built-in theme). Validated by `defineTheme`
  (F1); `renderMail` accepts only a `Theme` that came out of it: a branded type, and at
  run time a check that the object is one `defineTheme` returned (F1.8).

## 4.2 MailContent

| Field | Type | Constraints | Description |
| --- | --- | --- | --- |
| `subject` | string | 1 to 200 characters | Subject line, returned as is and used as `<title>`. |
| `preheader` | string | optional, at most 140 characters | Inbox preview line. |
| `blocks` | `Block[]` | 1 to 30 blocks | The body, in order. |
| `footerReason` | string | optional, 1 to 300 characters (an empty string is refused, F2.11) | Overrides `theme.footer.reason` for this mail. |

## 4.3 Block

A tagged union on `type`:

| `type` | Fields | Notes |
| --- | --- | --- |
| `heading` | `text` (1 to 120 characters) | One `<h1>` look; more than one heading is allowed but discouraged. |
| `paragraph` | `content`: string or `Inline[]` | |
| `button` | `label` (1 to 40), `url` (`https:`/`mailto:`, or loopback `http:`, F2.9), `fallback` (boolean, default true) | Followed by a fallback link unless `fallback: false`. |
| `link` | `lead` (string), `url` (as `button`) | A small line with a lead and the address in full. |
| `code` | `code` (1 to 12 characters, `[A-Z0-9]`), `group` (0 to 6, default 0) | One-time code; `group` inserts a space every n characters for display only. |
| `note` | `content`: string or `Inline[]` | Tinted box with the accent border. |
| `divider` | — | A 1 px line in `muted` at 30 % (`subtle` colour). |

`Inline` is a string, `{ bold: string }` or `{ text: string, url: string }`; its `url`
follows the `button` rule.

## 4.4 RenderedMail

| Field | Type | Description |
| --- | --- | --- |
| `subject` | string | The content's subject. |
| `html` | string | The full html document, starting with `<!doctype html>`. |
| `text` | string | The text part, lines joined with `\n`, ending with `\n`. |

- Migrations: none. A change of these types is a change of the package's major version
  when it breaks a consumer (F6).

## 4.5 Template (M3)

Stored as `templates/<project>/<id>.json`, keys in this order; compiled into
`src/templates/<project>.ts` by `scripts/build-templates.ts` (F9.6). Owner: mail-kit's
repository; written by hand, by Claude or by the studio's "Save" (F11.5), and changed only
through a pull request (F12). The studio writes nothing else: no database, no cache file,
no settings file.

| Field | Type | Constraints | Description |
| --- | --- | --- | --- |
| `id` | string | required, `^[a-z][a-z0-9]*(-[a-z0-9]+)*$`, 2 to 60 characters, equals the file name; its camel case (the module's constant) is unique in its project, is not `templates` and not a JavaScript reserved word | `magic-link`, `booking-confirmed`. |
| `project` | string | required, the same pattern, 2 to 40 characters, equals the folder name | The consumer it is written for (`majordome`). |
| `name` | string | required, 1 to 80 characters | Name shown in the studio. |
| `description` | string | optional, at most 300 characters | When the consumer sends it. |
| `theme` | string | required, the `id` of a built-in theme | Checked against the `Theme` passed to `renderTemplate` (F9.5). |
| `lang` | `"fr"` or `"en"` | required | The language of its text; shown in the list. |
| `variables` | `{ name, description?, sample }[]` | 0 to 30; `name` `^[a-zA-Z][a-zA-Z0-9]{0,39}$`, unique; `sample` a string, at most 2,000 characters, `example.com` addresses and fictitious tokens only | Values the consumer passes; `sample` feeds the viewer and the tests. |
| `subject` | string | as section 4.2, may hold placeholders | |
| `preheader` | string | optional, as section 4.2 | |
| `footerReason` | string | optional, as section 4.2 | |
| `blocks` | `TemplateBlock[]` | 1 to 30 | A `Block` of section 4.3 plus an optional `when`: a variable name; the block is left out when that value is the empty string (F9.4). |

- Placeholders `{{name}}` are allowed in every string field of a block (text, `content`
  runs, `label`, `lead`, `url`, `code`) and in `subject`, `preheader` and `footerReason`.
  Every placeholder names a declared variable and every variable is used (F9.8); a
  variable used only as a block's `when` counts as used.
- `renderTemplate(theme, template, values: Record<string, string>)` returns a
  `RenderedMail`: it checks the values (F9.3) and the theme (F9.5), drops the `when`
  blocks, replaces placeholders once, then calls `renderMail` (F9.1, F9.2).
- `Template`, `TemplateBlock` and `TemplateVariable` join `src/types.ts` in T17; adding
  them and `renderTemplate` is a minor version (`0.2.0`), nothing existing changes.
