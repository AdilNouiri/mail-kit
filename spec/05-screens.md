# 5. Screens

mail-kit's screens are the mails themselves. The mockups are real mail html, written by
`images/src/build-mockups.mjs` from `images/src/themes.json`, and rendered by
`images/src/render-mockups.sh` in headless Chromium, in light and dark, at 1280 × 800 and
390 × 844. They do not link a shared `mockup.css`: a mail can carry no external
stylesheet, so each file holds its own inline styles, as the real output will (F4.1).
Rebuild: `node spec/images/src/build-mockups.mjs && spec/images/src/render-mockups.sh`.

| Screen | Access | Content and actions | Features |
| --- | --- | --- | --- |
| Majordome magic-link mail | the recipient's mail client | heading, paragraph, button « Me connecter », fallback link, note, footer | F2, F4, F7 |
| Dream Studio sign-in code mail | the recipient's mail client | heading, paragraph, code, note, footer | F2, F4, F7 |
| Preview gallery `preview/index.html` | Claude and the owner, local file | links to every theme × sample, html, txt and PNG | F5 |
| Studio pages (M3) | the owner, `127.0.0.1` | section 5.4 | F10, F11, F12 |

## 5.1 The layout

Every mail has the same frame, top to bottom:

1. **Canvas**: the theme's `canvas`, 32 px above and below the card on wide screens, none
   on phones.
2. **Banner**: the theme's `brand`, 28 × 40 px padding (22 × 24 on phones), the logo
   (when set) and the wordmark in the display font, 26 px. Top corners rounded 16 px on
   wide screens, square on phones.
3. **Accent rule**: 4 px of `accent`.
4. **Card**: `card` background, 36 × 40 px padding (24 px sides on phones), bottom corners
   rounded 16 px; the blocks in order.
5. **Footer**: centred, 12 px, `footerText`: the reason, then the legal line and the
   optional link.

Blocks: heading 28/34 px display font; paragraph 16/24 px `textSoft`; button 16 px
semibold, 14 × 28 px padding, `buttonRadius`; fallback link 13/20 px `muted` with the
address in `link`, broken anywhere; code 30 px monospace, 8 px letter spacing, centred in
a `subtle` box (smaller, set inline, for a code over 12 displayed characters: F4.7); note 14/21 px in a `subtle` box with a 3 px `accent` left border; divider
1 px `subtle` line with 24 px above and below.

## 5.2 Majordome: magic-link mail

![Majordome magic-link mail, light, at 1280 × 800](images/05-majordome-magic-link.png)
![Majordome magic-link mail, light, at 390 × 844](images/05-majordome-magic-link-phone.png)
![Majordome magic-link mail, dark, at 1280 × 800](images/05-majordome-magic-link-dark.png)
![Majordome magic-link mail, dark, at 390 × 844](images/05-majordome-magic-link-dark-phone.png)

The theme follows Majordome's site (`public/site.css`): livery banner, lacquer accent and
button pill, linen canvas, Gloock wordmark and heading, Figtree body, bow-tie logo. The
mockup loads the fonts from local files; in Gmail and Outlook, which ignore web fonts,
the heading falls back to Georgia and the body to the system sans-serif. In dark mode the
card turns livery and the text linen; the banner keeps its colours.

## 5.3 Dream Studio: sign-in code mail

![Dream Studio code mail, light, at 1280 × 800](images/05-dream-studio-code.png)
![Dream Studio code mail, light, at 390 × 844](images/05-dream-studio-code-phone.png)
![Dream Studio code mail, dark, at 1280 × 800](images/05-dream-studio-code-dark.png)
![Dream Studio code mail, dark, at 390 × 844](images/05-dream-studio-code-dark-phone.png)

The theme follows Dream Studio's mail-service: black banner, pink accent, system fonts,
a spaced uppercase wordmark and no logo (the wordmark-only case of the banner). It shows
the code block, which Majordome does not use.

## 5.4 The studio (M3)

The studio's pages are web pages, not mails, so their mockups follow
`rules/code/frontend.md`: Basecoat over Tailwind CSS with the shared `theme.css`, static
html in `images/src/studio/` linking one built `mockup.css`, rendered at 1280 × 800 and
390 × 844, light only (dark follows the system through `theme.css`). Rebuild: the
commands in `images/src/studio/README.md`.

| Screen | Access | Content and actions | Features |
| --- | --- | --- | --- |
| Template list `/` | the owner, `http://127.0.0.1:4870/` | templates grouped by project with badges and usage, "In code" rows, senders without mail-kit, Rescan, New template | F10 |
| Editor `/t/<project>/<id>` | the owner | fields and blocks on the left, live viewer on the right (light or dark, 600 or 390, text), checks, Save, Ship; on a phone two tabs | F11, F12 |
| Creator `/new` | the owner | project, id, name, theme, language, start; Create | F11 |

### Template list

![Studio template list at 1280 × 800](images/05-studio-list.png)
![Studio template list at 390 × 844](images/05-studio-list-phone.png)

A project is a card with its rows: the name, the id muted under it, badges for the theme,
the language, "changed", and the usage on the right ("used by majordome" or "not used
yet"). The card header shows the template count, then "no consumer found" when no
scanned repository uses the project; the mockup's "mail-kit 0.1.2" (the consumer's tag)
is not shown, since the list data does not carry it (T22 D2). Code-mail files and the
senders' paths are relative to their repository or scan root, never absolute. On a wide
screen, the code mails ("In code", a muted card per project, marked
"not editable here") and "Sends mail without mail-kit" sit in a right column; on a phone
they follow the projects, with "not editable here" in the card header. The top bar holds
"Rescan" and "New template"; on a phone, "Rescan" is an icon button and a bottom tab bar
holds "Templates" and "New".

### Editor and viewer

![Studio editor at 1280 × 800](images/05-studio-editor.png)
![Studio editor, Preview tab, at 390 × 844](images/05-studio-editor-phone.png)

The left column holds the subject, preheader, footer reason, then the blocks as
collapsible cards (type badge, move up, move down, delete in a dropdown), "Add block",
and the variables panel with their samples. The right column is the viewer: a segmented
control for light or dark, 600 or 390, html or text; the mail in its sandboxed frame; the
checks under it as badges (size, the main contrast pairs, errors; every pair in a
popover). "Save" is the primary button; "Ship" a secondary one with a count of changed
files. On a phone, "Edit" and "Preview" are two tabs, "Save" is a full-width sticky
button above the bottom tab bar, and "Ship" sits in the header's "…" menu.

### Creator

![Studio creator at 1280 × 800](images/05-studio-new.png)
![Studio creator at 390 × 844](images/05-studio-new-phone.png)

One form: project (a select with "New project…"), id, name, theme, language, start
(blank, a sample mail, or a copy of a template). The defaults are the first project other
than `example`, the theme of the same name (else the first one), and a copy of that
project's first template. "Create" opens the editor.

### States the studio images do not show

- An error: the block card with a red border and the message under its field, the
  checks panel listing it, "Save" disabled. An error a variable's sample causes is also
  shown under that sample's field.
- A 409 on save: an alert "This template changed on disk" with "Reload".
- Ship: a sheet listing the files, "Open pull request", then the pull request's URL, or
  the failing step and its output.
- A scan in progress: "Rescan" disabled with a spinner; a root not found as a muted line.

## 5.5 States the mail images do not show

- **Outlook classic (Word engine)**: no rounded corners, the button drawn by VML with the
  same colours, the fallback stacks instead of web fonts, the card fixed at 600 px.
- **Gmail with forced dark mode** (Gmail apps invert colours themselves and ignore the
  media query): the banner and button keep their background colours; no accountless
  check can show it (decision 14), so it stays a gap listed in the M2 verification report.
- **A client without the `<style>` block**: the light layout at 600 px, scaled down by the
  client on a phone.
