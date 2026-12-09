# 11. Tasks

T0 runs first and alone. Two tasks with no dependency between them never modify the same
file.

Waves: 0 = T0; 1 = T1, T2, T3; 2 = T4, T8; 3 = T5, T9; 4 = T6; 5 = T10; 6 = T11; 7 = T7; 8 = T12; 9 = T13; 10 = T14; 11 = T15; 12 = T16; 13 = T17; 14 = T17b, T18, T19; 15 = T20, T21; 16 = T22, T23, T24; 17 = T26, T27; 18 = T25; 19 = T28; 20 = T29.

M3 (the studio) starts at T17, which plays T0's role for it: it freezes the new types,
the studio server's route registry and the test helpers, so that T18 to T24 never share a
file.

| Task | Wave |
| --- | --- |
| T0 | 0 |
| T1 | 1 |
| T2 | 1 |
| T3 | 1 |
| T4 | 2 |
| T5 | 3 |
| T6 | 4 |
| T7 | 7 |
| T8 | 2 |
| T9 | 3 |
| T10 | 5 |
| T11 | 6 |
| T12 | 8 |
| T13 | 9 |
| T14 | 10 |
| T15 | 11 |
| T16 | 12 |
| T17 | 13 |
| T17b | 14 |
| T18 | 14 |
| T19 | 14 |
| T20 | 15 |
| T21 | 15 |
| T22 | 16 |
| T23 | 16 |
| T24 | 16 |
| T25 | 18 |
| T26 | 17 |
| T27 | 17 |
| T28 | 19 |
| T29 | 20 |

### T0 — Skeleton, tooling and frozen interfaces

- **Depends on**: —
- **Files**: `package.json`, `package-lock.json`, `tsconfig.json`, `biome.json`, `vitest.config.ts`, `.gitignore`, `CLAUDE.md`, `README.md`, `CHANGELOG.md`, `src/types.ts`, `src/index.ts`, `src/escape.ts`, `src/render-mail.ts`, `src/themes/index.ts`, `src/theme.ts` (placeholder, T1 replaces it), `src/html/index.ts` (placeholder, T2), `src/text.ts` (placeholder, T3), `src/themes/majordome.ts`, `src/themes/dream-studio.ts`, `src/samples.ts` (placeholders, T4), `test/escape.test.ts`, `test/assumptions/`, `spec/decisions/T0.md`
- **Agent**: `architect` (opus, effort medium: freezes the types every other task uses)
- **Priority**: high
- **Estimate**: M
- **Covers**: —
- **Content**: Node 24 project, ESM, `strict` TypeScript; pinned dev dependencies
  (TypeScript, Biome, Vitest, `@cloudflare/vitest-plugin`, Playwright core,
  `pixelmatch`, `pngjs`), versions read from npm and recorded in `spec/decisions/T0.md`.
  `npm run check` as in `09-tests.md`, with the preview and fixture steps as no-ops that
  later tasks fill. `src/types.ts` holds every type of `04-data-model.md` and the error
  classes; `src/index.ts` exports `defineTheme` from `./theme`, `renderText` from `./text`
  and `renderMail` from `./render-mail` (T1, T3 and T2 create the first two; T0 writes
  `render-mail.ts`, which calls `renderHtml` from `./html/index` and `renderText`).
  `src/escape.ts` (html text and attribute escaping, tested). `package.json` `exports`
  for `.`, `./themes/*` and `./samples`. Verify and record in `test/assumptions/`: a
  Worker fixture can import a package from a `file:` path in `@cloudflare/vitest-plugin`; the
  headless shell renders `--blink-settings=preferredColorScheme`. `CLAUDE.md`: the check
  command, the rules of `01-vision-and-scope.md` section 1.5.
- **Criterion**: `heavy npm run check` green with stub modules; types compile; assumptions
  recorded.

### T1 — Theme validation and fixed strings

- **Depends on**: T0
- **Files**: `src/theme.ts`, `src/contrast.ts`, `src/i18n.ts`, `test/theme.test.ts`, `test/contrast.test.ts`, `spec/decisions/T1.md`
- **Agent**: `implementer` (sonnet, effort medium: fully specified, criteria tested)
- **Priority**: high
- **Estimate**: S
- **Covers**: F1
- **Content**: `defineTheme` with every rule of `04-data-model.md` section 4.1, WCAG
  relative luminance contrast, deep freeze and the brand symbol; `i18n.ts` with the fr
  and en strings of F2.5 and F3.
- **Criterion**: F1.1 to F1.5 tested (F1.6 is tested by T4); check green.

### T2 — HTML layout and blocks

- **Depends on**: T0
- **Files**: `src/html/`, `test/html/`, `test/lint/`, `spec/decisions/T2.md`
- **Agent**: `implementer` (opus, effort medium: client-compatibility judgement beyond the tests)
- **Priority**: high
- **Estimate**: M
- **Covers**: F2, F4
- **Explore first**: `spec/images/src/build-mockups.mjs` and the eight PNGs of
  `spec/images/`: the markup, inline styles and `<style>` rules to reproduce; plus the
  Outlook VML button pattern (cite the source in the decision log).
- **Content**: `renderHtml(theme, content)` in `src/html/index.ts`: layout, one module
  per block, the `<style>` block for phone and dark (`prefers-color-scheme` and
  `[data-ogsc]`), the MSO frame and VML button, the version comment (F6.5), URL and
  content checks raising `ContentError`. Tests build `Theme` objects through a local
  helper that casts the brand, so T1 is not needed. The F4 lint rules over a fixture
  theme × the three block sets.
- **Criterion**: F2.1 to F2.6, F2.8 and F4.1 to F4.6 tested (F4.3 and F4.4 in headless
  Chromium); check green.

### T3 — Plain-text part

- **Depends on**: T0
- **Files**: `src/text.ts`, `test/text.test.ts`, `spec/decisions/T3.md`
- **Agent**: `implementer` (sonnet, effort medium: fully specified, criteria tested)
- **Priority**: high
- **Estimate**: S
- **Covers**: F3
- **Content**: `renderText(theme, content)`: blocks in order, 76-column wrap on spaces,
  URLs never broken, French spacing before `:` for `fr`, the footer after `--`.
- **Criterion**: F3.1 to F3.5 tested; check green.

### T4 — Built-in themes, samples and logo assets

- **Depends on**: T1
- **Files**: `src/themes/majordome.ts`, `src/themes/dream-studio.ts`, `src/samples.ts`, `assets/`, `test/themes.test.ts`, `spec/decisions/T4.md`
- **Agent**: `fast-implementer` (sonnet, effort low: values copied from themes.json)
- **Priority**: high
- **Estimate**: S
- **Covers**: F7
- **Content**: the two themes from `spec/images/src/themes.json` through `defineTheme`;
  `samples.ts` with `magic-link`, `code` and `notice` in fr and en (the mockup texts);
  `assets/majordome/mail-logo.png` and the fonts copied from
  `spec/images/src/assets/`, SHA-256 in `assets/README.md`.
- **Criterion**: F1.6 and F7.1 to F7.3 tested; check green.

### T5 — Preview gallery and mockup comparison

- **Depends on**: T2, T3, T4
- **Files**: `scripts/preview.ts`, `test/preview.test.ts`, `test/mockup-match.test.ts`, `vitest.config.ts`, `package.json`, `spec/decisions/T5.md`
- **Agent**: `implementer` (sonnet, effort medium: fully specified, criteria tested)
- **Priority**: high
- **Estimate**: M
- **Covers**: F5, F2
- **Content**: `npm run preview` writes html, txt, index and PNGs (light and dark, both
  sizes) with logo and font URLs mapped to `assets/`; the F2.7 comparison against
  `spec/images/` with `pixelmatch`; the preview step of `npm run check`.
- **Criterion**: F5.1 to F5.3 and F2.7 tested; check green.

### T6 — Release, consumer fixtures and the first tag

- **Depends on**: T5, T8
- **Files**: `scripts/release.ts`, `test/consumers/`, `package.json`, `README.md`, `CHANGELOG.md`, `spec/decisions/T6.md`
- **Agent**: `implementer` (sonnet, effort medium: fully specified, criteria tested)
- **Priority**: high
- **Estimate**: M
- **Covers**: F6
- **Prerequisites**: P1
- **Content**: `release.ts` builds `dist/` from `src/` with `tsc` and explicit options
  (`--rewriteRelativeImportExtensions --declaration`; `tsconfig.json` is the no-emit
  development config, `decisions/T0.md` D4), commits it in one commit on a detached
  HEAD (a child of `origin/main`), tags that commit `v<version>` and pushes only the tag,
  so `main` never holds `dist/` (`decisions/T6.md` D2); Worker and Node
  fixtures that install the packed tarball; `README.md` usage with the Majordome example
  of `06-api.md`. Tag `v0.1.0` once M1's pull request is merged.
- **Criterion**: F6.1 to F6.5 tested; check green; `v0.1.0` installable from GitHub.

### T7 — Test sends and real-client checks

- **Depends on**: T6, T10, T11
- **Files**: `scripts/send-test.ts`, `test/send-test.test.ts`, `CHANGELOG.md`, `package.json`, `spec/decisions/T7.md`
- **Agent**: `tester` (sonnet, effort medium: verification against criteria)
- **Priority**: medium
- **Estimate**: M
- **Covers**: F8
- **Prerequisites**: P2
- **Content**: `send-test` with an injected `fetch` (unit-tested without network), the
  mailbox allow-list, the 429 retry; then the real sends and the Gmail web, Apple Mail
  (sandbox) and Outlook screenshots, sent to CCS with the verification report.
  Note (27 Nov 2026): T11 runs before T7 (`decisions/T6.md` D5) and writes the `0.1.1`
  release notes in `CHANGELOG.md` and the version bump in `package.json`. The integration
  branch is merged into the task branch (by the integrator) after T11 merges, before
  T7's own merge; T7 writes its entry in
  `CHANGELOG.md` as an `## Unreleased` section above T11's `## 0.1.1` (the mail clients
  checked belong to the next release, since `0.1.1` ships without them), and changes
  neither the `0.1.1` section nor the version. In `package.json`, T7 only adds the
  `send-test` script line that `06-api.md` requires.
  Note (27 Nov 2026): the Gmail web, Apple Mail and Outlook checks (F8.3 to F8.5) move to
  T12: Claude's vault mailbox (Cloudflare Email Routing) has no web client and no IMAP
  (`decisions/T7.md` D7, assumption 3). T7 keeps the script, its tests, the real sends
  and F8.1, F8.2 and F8.6.
- **Criterion**: F8.1, F8.2 and F8.6 checked; F8.3 to F8.5 moved to T12; report sent;
  check green.

### T12 — Client checks without mailboxes

- **Depends on**: T7
- **Files**: `CHANGELOG.md`, `spec/decisions/T12.md`, `test/clients/` (any screenshot recipe it needs)
- **Agent**: `tester` (sonnet, effort medium: verification against criteria)
- **Priority**: medium
- **Estimate**: M
- **Covers**: F8
- **Content**: F8.3 to F8.5 without any mailbox (decision 14), over every built-in
  theme × sample rendered by `renderMail` (the mails T7 sent). Before writing the
  emulations, read Gmail's CSS documentation
  (`https://developers.google.com/workspace/gmail/design/css`) and the caniemail data
  for `gmail` and `outlook-com` (`https://github.com/hteumeuleu/caniemail`), and cite in
  `spec/decisions/T12.md` the source of each rule applied; a rule without a source is not
  applied. Gmail (variants A and B) and Outlook.com (`x_` prefixes) are emulated by a
  script of `test/clients/` that transforms the html and screenshots it with
  `$CCS_TEST_CHROME`, headless. Apple Mail: the `.eml` files are opened with
  `qlmanage -p` (Mail's Quick Look extension) inside `sandbox run`, guest in light then
  dark appearance, `screencapture` in the guest; never on the host screen. If the
  extension does not render in the guest, the fallback is Playwright's WebKit, headless,
  and F8.4 is then reported as emulated. Recipes (`sandbox.json`, scripts) live under
  `test/clients/` and run on demand, not in `npm run check`. Screenshots go to CCS with
  the verification report, each criterion marked "emulated" or "real renderer" as F8
  says. `CHANGELOG.md`: the clients checked, each with its mark, go into T7's
  `## Unreleased` section (F8.6).
- **Criterion**: F8.3 and F8.5 checked as emulated and F8.4 with Apple Mail's renderer
  (or as emulated after the fallback), with screenshots; no criterion reported as passed
  in real Gmail or real Outlook; report sent; F8.6's `CHANGELOG.md` line lists each
  client with its mark; check green.

### T8 — Long codes on phones and the CI workflow (light batch)

- **Depends on**: T2
- **Files**: `src/html/blocks/code.ts`, `test/lint/code-width.test.ts`, `.github/workflows/check.yml`, `spec/decisions/T8.md`
- **Agent**: `implementer` (sonnet, effort medium: two small items, fully specified, criteria tested)
- **Priority**: high
- **Estimate**: S
- **Covers**: F4
- **Content**: a light batch of two items found by T2:
  - [ ] `renderCode` sets the code cell's inline `font-size` and `letter-spacing` from
    the displayed length n (code plus group spaces): n ≤ 12 keeps 30 px and 8 px (no
    change to the mockups); 13 ≤ n ≤ 16 uses 22 px and 4 px; 17 ≤ n ≤ 23 uses 16 px and
    2 px, `line-height` scaled to match, `white-space:nowrap`. Inline, not in the
    `<style>` block, so it also fits a client that drops that block and the 600 px
    desktop card. F4.7 tested in headless Chromium with the helpers of
    `test/lint/browser.ts`, plus a check that the `code` sample's markup is unchanged.
  - [x] `.github/workflows/check.yml`, a first workflow (merged). Its push trigger and
    browser tests on GitHub broke the CI rule; T9 replaces it (decision 12).
- **Criterion**: F4.7 tested; check green on the Mac.

### T9 — CI workflow per the CI rule (light)

- **Depends on**: T8
- **Files**: `.github/workflows/check.yml`
- **Agent**: `fast-implementer` (sonnet, effort low: one workflow file, fully specified)
- **Priority**: high
- **Estimate**: S
- **Covers**: F4
- **Content**: rewrite `check.yml` per `rules/code/ci-workflows.md` of `claude-memory`,
  on the model of `template-node`'s `.github/workflows/ci.yml` but without its copy mode:
  - `on`: `pull_request` with `types: [opened, synchronize, reopened,
    ready_for_review, labeled]` and `paths-ignore: ['**/*.md', 'spec/**', 'docs/**']`,
    plus `workflow_dispatch`; never `push`. With `paths-ignore` the check is not a
    required check (`template-node`'s `scripts/protect-default-branch.ts` leaves out a
    workflow that filters by path), so no copy mode and no `scripts/ci/`.
  - One job `check`, `ubuntu-latest`, with the rule's exact one-line `if` on the job,
    job-level `concurrency` on `${{ github.workflow }}-${{ github.ref }}` with
    `cancel-in-progress: true`, `timeout-minutes: 10` (about twice a quick check),
    `permissions: contents: read`.
  - Steps: `actions/checkout` (`persist-credentials: false`), `actions/setup-node`
    (Node 24, npm cache), `npm ci`, `npx biome ci`, `npx tsc --noEmit`,
    `npx vitest run --exclude test/lint/browser.test.ts --exclude
    test/lint/code-width.test.ts --exclude test/mockup-match.test.ts --exclude
    test/preview.test.ts` (the config's own excludes still apply: check it). No
    Playwright install, no `npm run` script: T6 reworks `package.json` in parallel.
  - Action major versions as in `template-node` (`checkout@v7`, `setup-node@v7`).
- **Criterion**: `actionlint`-clean or read line by line against the rule; the quick
  steps run on the Mac with the same commands and pass; the first run on the pull request
  of M1 (or a `workflow_dispatch`) green with no browser test started.

### T10 — Node 22 run of the Node fixture (light)

- **Depends on**: T6
- **Files**: `package.json`, `spec/decisions/T10.md`
- **Agent**: `fast-implementer` (sonnet, effort low: one script, fully specified)
- **Priority**: high
- **Estimate**: S
- **Covers**: F6
- **Content**: F6.3 says Node 22, and the Mac runs Node 24. Add a script
  `test:node22` that runs the Node consumer fixture (`test/consumers/node/*.test.mjs`,
  after T6's `test/consumers/prepare.ts node`) with
  `npx -y node@22.23.5 --test …` (the `node` npm package; 22.23.5 is the newest 22.x on
  the registry, published 12 Nov 2026, read with `npm view node@22 version`), and call it
  in `check` right after `test:node`. **UNVERIFIED**: that `npx node@22.23.5` runs on
  darwin-arm64 without a global install; verify first and record it in
  `spec/decisions/T10.md`; if it fails, use another pinned Node 22 that needs no global
  change (a cached download under the system temp folder) and record which. Mac only,
  never in CI.
- **Criterion**: `npm run test:node22` passes and prints `v22.23.5` from
  `process.version` in the fixture's run; `heavy npm run check` green.

### T11 — Loopback `http:` links and release 0.1.1

- **Depends on**: T6, T10
- **Files**: `src/escape.ts`, `src/html/check.ts`, `src/types.ts`, `test/escape.test.ts`, `test/html/render.test.ts`, `test/text.test.ts`, `test/theme.test.ts`, `CLAUDE.md`, `CHANGELOG.md`, `package.json`, `package-lock.json`, `README.md`, `spec/decisions/T11.md`
- **Agent**: `implementer` (opus, effort high: security, URL validation)
- **Priority**: high
- **Estimate**: S
- **Covers**: F2
- **Content**: found by the Majordome session adopting v0.1.0: its magic link is built
  from the request origin, `http://localhost:<port>` or `http://127.0.0.1:<port>` under
  `wrangler dev` and its Playwright e2e harness, so every button and link block threw a
  `ContentError` and its local sign-in answered 500 (`decisions/T6.md` D5, decision 13).
  - Content URLs (button, link block, inline link) accept loopback `http:` exactly as
    F2.9 says; `src/theme.ts` keeps `https:` only and is not changed: extend
    `isAllowedUrl` so its existing callers keep their meaning (for example a separate
    scheme value used only by `src/html/check.ts`), and update the `ContentError`
    message. The text part follows through `renderHtml`'s checks
    (`src/render-mail.ts`); test it anyway.
  - Tests: every accepted and refused URL of F2.9 in `test/escape.test.ts`, the button
    (`href` and fallback link), the link block and an inline link in
    `test/html/render.test.ts` and `test/text.test.ts`, and a loopback logo,
    web font and footer link still refused in `test/theme.test.ts`.
  - `src/types.ts`: the `url` doc comments of the button, link and inline link, and
    `VERSION` to `0.1.1` (`scripts/release.ts` refuses a `VERSION` that differs from
    `package.json`); `package.json` and `package-lock.json` (`npm version 0.1.1
    --no-git-tag-version`); `README.md`'s install line to `#v0.1.1`.
  - `CLAUDE.md`: the URL rule line becomes "Only `https:` and `mailto:` URLs are accepted,
    plus loopback `http:` in content blocks (F2.9); theme URLs are `https:` only."
  - `CHANGELOG.md`: a `## 0.1.1` section above `## 0.1.0` whose release notes cover the
    loopback change only (loopback `http:` in content, the lookalikes and userinfo
    refused, theme URLs unchanged, mail clients checked: none new); T7 adds its own
    `## Unreleased` section above it later.
  - The tag `v0.1.1` itself is made by the loop from `main` after the integration pull
    request merges, with `scripts/release.ts`, as T6 describes (`decisions/T6.md` D2);
    this task does not tag.
- **Criterion**: F2.9 tested with every lookalike, userinfo, shorthand and uppercase case
  it names, and F2.4 still tested; theme URLs still refuse `http:`; `heavy npm run check`
  green; `CHANGELOG.md` has a `0.1.1` entry; `VERSION`, `package.json` and
  `package-lock.json` say `0.1.1`.

The four tasks below apply the project's final review (28 Nov 2026, verdict mergeable,
12 non-blocking points; decision 15) and ship as `0.1.2`. They run one after the other:
T13 and T14 share `src/render-mail.ts` and `src/text.ts`, T15 regenerates the `.eml` files
after T14's text-part change, and T16 bumps the version last. Each item names its review
point; the review file is quoted where a task needs its measurements.

### T13 — Hardening: URLs, CSS values, malformed content, send-test output

- **Depends on**: T12
- **Files**: `src/escape.ts`, `src/theme.ts`, `src/html/css.ts`, `src/html/check.ts`, `src/render-mail.ts`, `src/text.ts`, `scripts/send-test.ts`, `test/escape.test.ts`, `test/theme.test.ts`, `test/html/render.test.ts`, `test/html/fixtures.ts`, `test/send-test.test.ts`, `test/text.test.ts`, `test/lint/compat.test.ts`, `spec/decisions/T13.md`
- **Agent**: `implementer` (opus, effort high: security, URL validation, escaping, secret output)
- **Sensitive**: security (URL and CSS value validation, escaping) and a secret that must never reach the output.
- **Priority**: high
- **Estimate**: M
- **Covers**: F1, F2, F8
- **Content**: a light batch of hardening items, one test each, named after its criterion.
  - [ ] Point 5, F2.10: `isAllowedUrl` refuses userinfo, `\`, the bidi controls and the
    zero-width characters for every scheme, content and theme URLs alike.
  - [ ] Point 6, F1.7: `defineTheme` refuses `&`, control characters and the characters
    `cssValue` strips in `fonts.display`, `fonts.text` and `webFonts[].family`;
    `cssValue` also strips `&`; its doc comment says why.
  - [ ] Point 7 and the empty-paragraph item of point 8, F2.11: `checkRichText` refuses an
    inline whose `bold` is present and not a string; the block check loops by index, so a
    hole is a `ContentError`; an empty or blank paragraph or note text and an empty
    `footerReason` are refused.
  - [ ] Point 12, F2.12 and F1.8: `renderText` runs the content checks `renderMail` runs;
    `defineTheme` records each theme it returns (a module `WeakSet`), and `renderMail` and
    `renderText` throw `ThemeError` (`path` `theme`) for any other object. The built-in
    themes and `test/html/fixtures.ts` go through `defineTheme` (`testTheme` calls it; the
    stand-ins stay, built with `defineTheme`, and the stale comment naming T1 goes).
    Verify the Worker and Node fixtures still pass (they import built-in themes).
  - [ ] Point 9, F8.7: the three messages of `scripts/send-test.ts` that print
    `input.theme`, `input.sample` and `input.to` list the accepted values or say the
    address is not in `MAIL_KIT_TEST_MAILBOXES`; both cases added to
    `test/send-test.test.ts` with a key-shaped value that must not appear in the output.
    Moved here from the batch of plain fixes because it guards a secret (the grid gives
    secrets to `opus`).
- **Criterion**: F1.7, F1.8, F2.10, F2.11, F2.12 and F8.7 tested; every URL and value of
  review points 5 and 6 refused in a test; no rendered sample changes (the `.eml` freshness
  is checked by T15); `heavy npm run check` green.

### T14 — Plain fixes: note links, built-in lint cases, size guard, text part

- **Depends on**: T13
- **Files**: `src/html/style.ts`, `src/html/rich-text.ts`, `src/html/blocks/note.ts`, `src/render-mail.ts`, `src/text.ts`, `test/lint/compat.test.ts`, `test/lint/browser.test.ts`, `test/lint/code-width.test.ts`, `test/text.test.ts`, `spec/decisions/T14.md`
- **Agent**: `implementer` (sonnet, effort medium: fully specified, criteria tested)
- **Priority**: medium
- **Estimate**: M
- **Covers**: F3, F4
- **Content**: a light batch, one test each, named after its criterion.
  - [ ] Point 1, F4.9: an inline link inside a note takes the note's own text colour,
    underlined: inline style `textSoft` in light, and a dark rule (`.mk-note .mk-link`,
    plus its `[data-ogsc]` copy) to `dark.text`; a fixture with a link in a note in
    `test/lint/browser.test.ts` measures 4.5:1 in both schemes for both built-in themes.
  - [ ] Point 2: `test/lint/compat.test.ts`, `browser.test.ts` and `code-width.test.ts`
    build their cases from `builtInThemes` and the samples of `src/samples.ts`, keeping the
    `notice` fixture of `test/html/fixtures.ts` for the link block and the inline link no
    sample holds (read it, do not change it: T13 owns it).
  - [ ] Point 3, F4.8: `renderMail` measures the html in UTF-8 bytes (`TextEncoder`) and
    throws `ContentError` (`field` `html`, the size in the message) above 100,000; tests
    with 30 buttons of 2,000-character URLs (refused) and the samples (accepted, under
    60 KB).
  - [ ] Point 8, F3.3 and F3.5: headings wrap at 76 like other lines and the `=` line has
    the length of the longest heading line in grapheme clusters (`Intl.Segmenter`);
    words split on `[ \t\r\n]+` only, so U+00A0 and U+202F stay. **UNVERIFIED**: that
    `Intl.Segmenter` exists in `workerd`; the Worker fixture of the check proves it; if it
    does not, count code points and record it in `spec/decisions/T14.md`.
- **Criterion**: F3.3, F3.5, F4.8 and F4.9 tested; the F4 lint and browser tests run over
  every built-in theme × sample; `heavy npm run check` green (the committed `.eml` files
  may go stale here: T15 regenerates them).

### T15 — Release script, docs and the `.eml` freshness check

- **Depends on**: T14
- **Files**: `scripts/release.ts`, `test/consumers/release/release.test.ts`, `package.json`, `README.md`, `CLAUDE.md`, `test/clients/apple-mail/eml/`, `spec/decisions/T15.md`
- **Agent**: `fast-implementer` (sonnet, effort low: mechanical, fully specified script and docs changes)
- **Priority**: medium
- **Estimate**: S
- **Covers**: F6, F8
- **Content**: a light batch.
  - [ ] Point 10, F6.6 and F6's identity edge case: the real mode of `scripts/release.ts`
    no longer sets `user.name` and `user.email` and refuses when git has no identity;
    `--dry-run` keeps the stand-in identity in its temporary clone; both modes refuse a
    `VERSION` without a `## <version>` heading in `CHANGELOG.md`. Tests in
    `test/consumers/release/release.test.ts`.
  - [ ] Point 11, F8.8: `node test/clients/run.ts` rewrites the `.eml` files after T14,
    and `package.json`'s `check` script runs `node test/clients/run.ts --verify` after
    `test:mockup`.
  - [ ] Point 11: `README.md`'s URL line adds loopback `http:` in content (F2.9), and the
    README gains `npm run send-test` (06-api) and the client recipes of `test/clients/`
    (all emulated, decision 14); `CLAUDE.md`'s size line becomes "The samples stay under
    60 KB (F4.5); `renderMail` refuses html over 100,000 bytes (F4.8)."
- **Criterion**: F6.6 and F8.8 tested; `npm run check` runs the `.eml` verify step and is
  green with `heavy`; the README and `CLAUDE.md` lines as above.

### T16 — Release 0.1.2

- **Depends on**: T13, T14, T15
- **Files**: `src/types.ts`, `package.json`, `package-lock.json`, `README.md`, `CHANGELOG.md`, `test/clients/apple-mail/eml/`, `spec/decisions/T16.md`
- **Agent**: `fast-implementer` (sonnet, effort low: mechanical version bump and release notes)
- **Priority**: medium
- **Estimate**: S
- **Covers**: F6, F8
- **Content**: `VERSION` in `src/types.ts`, `package.json` and `package-lock.json`
  (`npm version 0.1.2 --no-git-tag-version`) to `0.1.2`; `README.md`'s install line to
  `#v0.1.2`; `CHANGELOG.md`: the `## Unreleased` section becomes `## 0.1.2`, with the
  T13 to T15 changes (the hardening of F1.7, F1.8, F2.10 to F2.12 named as possibly
  breaking only for a caller that relied on them: a cast theme, an empty `footerReason`,
  a URL with userinfo) and the clients line of F8.6, each client marked "emulated", the
  report named by its CCS report id instead of the `http://127.0.0.1` address (review
  point 11); the `.eml` files rewritten with `node test/clients/run.ts`, since the version
  stamp changes. The tag `v0.1.2` is made by the loop from `main` after the integration
  pull request merges, with `scripts/release.ts` (`decisions/T6.md` D2, as for T11); this
  task does not tag.
- **Criterion**: `VERSION`, `package.json` and `package-lock.json` say `0.1.2`;
  `CHANGELOG.md` has `## 0.1.2` with every client marked and no local address; the
  release tests (F6.6, run by the check) pass; `heavy npm run check` green.

### T17 — Studio skeleton and frozen interfaces (M3)

- **Depends on**: T9, T16
- **Files**: `src/types.ts`, `src/index.ts`, `src/render-template.ts` (stub, T18), `src/templates/.gitkeep`, `templates/.gitkeep`, `scripts/build-templates.ts` (typed stub, T18), `scripts/template-check.ts` (typed stub, T18), `package.json`, `package-lock.json`, `tsconfig.json`, `biome.json`, `.gitignore`, `.github/workflows/check.yml`, `studio/types.ts`, `studio/server.ts`, `studio/guard.ts` (typed stub, T17b), `studio/routes/index.ts`, `studio/routes/templates.ts`, `studio/routes/render.ts`, `studio/routes/ship.ts`, `studio/routes/list.ts`, `studio/routes/editor.ts` (each a stub exporting `routes: Route[] = []`), `studio/scan.ts`, `studio/store.ts`, `studio/ship.ts` (typed stubs), `studio/views/layout.ts`, `studio/styles/input.css`, `studio/styles/theme.css`, `studio/public/app.js` (stub, T23), `test/studio/helpers.ts`, `test/studio/global-setup.ts`, `test/studio/server.test.ts`, `spec/decisions/T17.md`
- **Agent**: `architect` (opus, effort medium: freezes the types, the studio interfaces and the route registry every M3 task uses)
- **Priority**: high
- **Estimate**: L
- **Covers**: —
- **Content**: `src/types.ts` gains `Template`, `TemplateBlock`, `TemplateVariable` of
  section 4.5 (only additions); `src/index.ts` exports `renderTemplate` from
  `./render-template` (a stub that throws "not implemented"). Typed stubs that throw,
  with their final signatures, every root-dependent function taking the root as an
  argument (tests run on temporary repositories): `checkTemplate(json, path)`,
  `buildTemplates({ root, project?, verify })`, `scan(roots, ctx)`, the store API
  (list, read with hash, write, delete, changed files) and `ship(files, ctx)`.
  `studio/types.ts` freezes `Route`, `StudioContext` (registry root, scan roots, the
  last scan, a clock, the `git` and `gh` paths, env), `ScanResult` (imported names per
  consumer module, code mails, other senders, roots not found), the store types and
  the data shape of `GET /api/templates`. `package.json`: the export `./templates/*`
  (`dist/templates/*.js` and `.d.ts`), the scripts `studio` (`node studio/server.ts`,
  refusing Node under 22.18 with a clear message), `prestudio` and `build:studio-css`
  (the Tailwind CLI on `studio/styles/input.css` into the git-ignored
  `studio/public/studio.css`), `build-templates`, and `check` gains
  `node scripts/build-templates.ts --verify` and the studio tests; dev dependencies
  `basecoat-css` 1.3.0, `tailwindcss` and `@tailwindcss/cli` 4.3.5 (pinned, re-read from
  npm and recorded). `tsconfig.json` includes `studio/`; `biome.json` keeps the Worker
  rules for `src/` only, excludes `templates/`, `studio/public/studio.css` and
  `studio/styles/theme.css`, and turns the formatter off (linter kept) for
  `src/templates/**`, whose format `build-templates` owns. `.github/workflows/check.yml`
  excludes `test/**/*.browser.test.ts` from its `vitest run` (decision 12).
  `studio/server.ts`: `node:http` on `127.0.0.1`, port `4870` or the next free up to
  `+20`, `--port`, calls `guard(req, ctx)` from `studio/guard.ts` before any route,
  serves `/studio.css` and `/app.js` at fixed paths only (no directory listing), the
  error shape of 06-api 6.3, and the route registry (`studio/routes/index.ts`) importing
  one module per route group, so T19 to T24 each fill their own file.
  `studio/views/layout.ts`: `layout(title, body, { actions?, bottomBar? })`, the html
  shell (viewport with `viewport-fit=cover`, `studio.css`, top bar with "Templates" and
  "New template", the bottom tab bar under 640 px unless `bottomBar: false`,
  `escapeHtml` from `src/escape.ts`). `studio/styles/theme.css`: `frontend/theme.css` of
  `claude-memory` copied unchanged. `test/studio/global-setup.ts` builds `studio.css`
  once; `test/studio/helpers.ts` starts the server on a random port over a temporary
  registry, makes a temporary git repository with a bare `origin`, writes a `gh` stub
  that records its arguments and passes its path through `StudioContext`, and sets
  `GIT_AUTHOR_*` and `GIT_COMMITTER_*` (`example.com`) in the env of the git commands of
  the tests, never a git config.
- **Criterion**: types compile; the server starts over the stubs and routes `GET /` to a
  placeholder page; `npm run studio` builds the CSS, prints its address and stops
  cleanly on SIGINT; `biome check .` green with a pretty-printed template JSON and a
  generated module present; CI's `vitest run` skips browser files; `heavy npm run check`
  green with the stubs.

### T17b — Studio request guard (M3)

- **Depends on**: T17
- **Files**: `studio/guard.ts`, `test/studio/guard.test.ts`, `spec/decisions/T17b.md`
- **Agent**: `implementer` (opus, effort high: security, the CSRF and DNS-rebinding defence of the local server)
- **Sensitive**: security (the only defence of a server without sign-in that writes files and pushes to GitHub).
- **Priority**: high
- **Estimate**: S
- **Covers**: F10
- **Content**: `guard(req, ctx)` of 06-api 6.3 and section 8: `Host` must be
  `127.0.0.1:<port>` or `localhost:<port>` exactly (else 421); every non-GET request
  needs `Origin` equal to the studio's origin and `Content-Type: application/json`
  (else 403), and never answers a CORS preflight; bodies over 512 KB stop with 413
  before they are read whole.
- **Criterion**: F10.1 tested: a foreign, missing or port-less `Host` (421), a write
  without `Origin`, with a foreign one, with `null` or with a form content type (403), a
  preflight `OPTIONS` (no CORS header), and a 513 KB body (413); `heavy npm run check`
  green.

### T18 — `renderTemplate` and the template build (M3)

- **Depends on**: T17
- **Files**: `src/render-template.ts`, `scripts/build-templates.ts`, `scripts/template-check.ts`, `templates/example/welcome.json`, `src/templates/example.ts`, `test/render-template.test.ts`, `test/build-templates.test.ts`, `test/templates.test.ts`, `test/lint/rules.ts`, `test/lint/compat.test.ts`, `test/consumers/node/templates.test.mjs`, `spec/decisions/T18.md`
- **Agent**: `implementer` (sonnet, effort medium: fully specified, criteria tested)
- **Priority**: high
- **Estimate**: M
- **Covers**: F9
- **Content**: `renderTemplate` of section 4.5 (F9.1 to F9.5): check values, check the
  theme `id`, drop `when` blocks, replace `{{name}}` once in every string field, then
  `renderMail`; pure, no Node import. `scripts/template-check.ts` exports
  `checkTemplate(json, path): { template?, errors }` with every rule of F9.8 and section
  4.5 (used by the build, the store of T20 and the studio's save). `build-templates.ts`
  writes `src/templates/<project>.ts` (a header line "generated by
  scripts/build-templates.ts", one `export const` per template typed `Template`, then
  `templates`), deterministic order by id; `--verify`. `templates/example/welcome.json`:
  one English example on the `dream-studio` theme so the registry is never empty in the
  tests. Values are looked up with `Object.hasOwn` (a variable may be named
  `constructor`). `test/templates.test.ts` discovers `templates/*/*.json` through
  `checkTemplate` (so T21's templates are covered without touching it) and runs F9.7
  with the F4 rules, extracted from `test/lint/compat.test.ts` into a shared
  `test/lint/rules.ts`. F9.1 and F9.5 are tested on an inline template with the
  magic-link content (T21 makes the real file). `test/consumers/node/templates.test.mjs`
  imports `mail-kit/templates/example` from the packed tarball (F9.6's export).
- **Criterion**: F9.1 to F9.8 tested, one test per criterion named after it, with the
  reserved and repeated constants of F9.8; `build-templates --verify` green;
  `heavy npm run check` green.

### T19 — Usage scan (M3)

- **Depends on**: T17
- **Files**: `studio/scan.ts`, `test/studio/scan.test.ts`, `test/studio/fixtures/scan/`, `spec/decisions/T19.md`
- **Agent**: `implementer` (sonnet, effort medium: fully specified, criteria tested)
- **Priority**: medium
- **Estimate**: M
- **Covers**: F10
- **Content**: `scan(roots, ctx): Promise<ScanResult>` (frozen in T17): it returns the
  names each consumer imports from `mail-kit/templates/<project>`, and T20 maps them to
  ids by the camel case of each registry id (unique, section 4.5). It finds git repositories under each root (depth at most 3,
  no symbolic links, skip `node_modules`, `dist`, `*.noindex`, `*-wt`), read each
  `package.json` (root and sub-folders listed by `git ls-files`), detect `mail-kit` and
  its installed tag, `resend`, `nodemailer`; in a consumer, read tracked `.ts`, `.tsx`,
  `.js`, `.mjs` files (at most 5,000) for imports from `mail-kit/templates/<project>`
  with the names used in `renderTemplate` calls, and for `renderMail(` calls with file,
  line and the subject when it is a string literal or a same-file constant. Git through
  `execFile`. Fixtures: three small repositories built in a temporary folder by the test
  (a consumer with both kinds of call, a sender with `resend` only, an unrelated one),
  never the owner's real repositories.
- **Criterion**: F10.4 to F10.6 and the edge cases (missing root, unreadable repository,
  5,000-file cap) tested; a scan of the fixtures takes under 2 s; `heavy npm run check`
  green.

### T20 — Template store and its routes (M3)

- **Depends on**: T17b, T18, T19
- **Files**: `studio/store.ts`, `studio/routes/templates.ts`, `test/studio/store.test.ts`, `test/studio/routes-templates.test.ts`, `spec/decisions/T20.md`
- **Agent**: `implementer` (opus, effort high: security and persisted data, writes and deletes files from HTTP input)
- **Sensitive**: security (paths built from request input) and persisted data (the template files).
- **Priority**: high
- **Estimate**: M
- **Covers**: F11
- **Content**: `store.ts`: list, read (with SHA-256 `hash`), write and delete
  `templates/<project>/<id>.json` with the path rules of section 8 (patterns first, then
  the resolved path inside `templates/`), `checkTemplate` before any write, the hash
  check (409), keys in section 4.5's order with 2-space JSON and a final newline, then
  `build-templates` for that project; "changed" from `git diff --quiet HEAD -- <file>`
  and untracked files. `routes/templates.ts`: `GET /api/templates` (the store and the
  last scan, run lazily on the first `GET /` or `GET /api/templates`, the imported names
  mapped to ids), `POST /api/scan`, `GET`, `PUT` and `DELETE
  /api/templates/<project>/<id>` of 06-api 6.3; delete refused while used (F11.7).
- **Criterion**: F11.5 and F11.7 tested, with traversal attempts (`..`, encoded `%2e%2e`,
  `/`, `\`, absolute paths) refused before any file access, and a 409 on a stale hash;
  `heavy npm run check` green.

### T21 — Majordome's mails in the registry (M3)

- **Depends on**: T18
- **Files**: `templates/majordome/`, `src/templates/majordome.ts`, `test/templates-majordome.test.ts`, `test/fixtures/majordome/`, `spec/decisions/T21.md`
- **Agent**: `implementer` (opus, effort medium: modelling code branches as variables and `when` blocks needs judgement)
- **Priority**: medium
- **Estimate**: L
- **Explore first**: read Majordome's `app/src/features/auth/mail.tsx` and
  `app/src/booking/mails.tsx` on its `main` branch (read only, `~/projects/ventures/majordome`),
  and list each mail with its subject, preheader, blocks, footer reason and the parts
  computed in code.
- **Covers**: F9
- **Content**: one template per mail (the magic link and each booking mail), French, on
  the `majordome` theme, the computed parts as variables (`when` for optional lines),
  samples with `example.com` addresses and fictitious tokens. Fixtures: per code branch,
  the inputs, the template values, and the `ThemeInput` and `MailContent` the code mail
  passes to `defineTheme` and `renderMail`, captured once by a vitest test run in a
  temporary copy of Majordome's app (a `vi.mock("mail-kit")` passthrough, a D1 stub and
  a fake sender), its command recorded in `decisions/T21.md`; nothing is written in
  Majordome's repository. The test compares
  `renderTemplate(defineTheme(themeInput), template, values).html` with
  `renderMail(defineTheme(themeInput), content).html` at the current `src/`, so no html
  with a version stamp is committed. A mail that cannot be one template (assumption 6)
  stays in code and is recorded.
- **Criterion**: F9.9 tested per template and per code branch; F9.7 green over them;
  `heavy npm run check` green.

### T22 — Studio list page (M3)

- **Depends on**: T17b, T19, T20
- **Files**: `studio/views/list.ts`, `studio/routes/list.ts`, `studio/public/list.js`, `test/studio/list.test.ts`, `test/studio/list.browser.test.ts`, `spec/decisions/T22.md`
- **Agent**: `implementer` (sonnet, effort medium: fully specified, criteria tested)
- **Priority**: high
- **Estimate**: M
- **Covers**: F10
- **Content**: `GET /` server-rendered from the data of `GET /api/templates`, as in the
  mockup `05-studio-list`: projects as sections, one row per template (name, id muted,
  theme and language badges, variables count, "changed" badge, "used by …" or "not used
  yet"), "adoption pending" on a project with no use, the "In code" rows marked "not
  editable here", "Sends mail without mail-kit", the scan time and a "Rescan" button
  (a form posting with `fetch`, then reload), roots not found as muted lines. Basecoat
  classes only, no hand-written component CSS. Browser test at 1280 × 800, 390 × 844,
  375 × 667 and 360 × 740 with touch and scale 3.
- **Criterion**: F10.1 to F10.3, F10.5 to F10.7 tested; screenshots at both main sizes
  match the mockup's layout (checked by eye in the verification report); `heavy npm run
  check` green.

### T23 — Editor, creator and live viewer (M3)

- **Depends on**: T17b, T20
- **Files**: `studio/views/editor.ts`, `studio/views/new.ts`, `studio/routes/editor.ts`, `studio/routes/render.ts`, `studio/public/app.js`, `test/studio/render.test.ts`, `test/studio/editor.browser.test.ts`, `spec/decisions/T23.md`
- **Agent**: `implementer` (opus, effort medium: a browser editor with many interacting parts, decisions left to the agent)
- **Priority**: high
- **Estimate**: L
- **Covers**: F11
- **Content**: `POST /api/render` (render, `bytes`, contrast pairs from `src/contrast.ts`,
  errors with `blockIndex`); `GET /t/<project>/<id>` and `GET /new` server-rendered as
  the mockups `05-studio-editor` and `05-studio-new`; `app.js` (plain ES module, no
  framework, no dependency): the form state, block add, move, delete and `when`, inline
  runs, the variables panel with unused detection, a 250 ms debounced render, the
  viewer `iframe` with `sandbox=""` and `srcdoc`, light and dark (the html rendered
  with a `color-scheme` wrapper the server adds for the viewer only, never in the saved
  mail), 600 and 390 widths, the text tab, the checks panel, save with the hash, the
  409 reload offer, the leave-page prompt, the creator's starts (blank, sample,
  copy), rename and delete (typed id), and the "Ship" button with its confirm sheet
  listing `GET /api/ship`'s files and showing the pull request's URL with the answer's
  `notice` (F12.4), or the failing step (the server side is T24's). Under 640 px, "Edit"
  and "Preview" tabs, "Save" sticky above the bottom tab bar, "Ship" in the header's
  "…" menu (mockup `05-studio-editor-phone`).
- **Criterion**: F11.1 to F11.4, F11.6, F11.8 and the display of F12.4 (with a mocked
  `/api/ship`) tested in the browser test (a field change updates the viewer within
  500 ms; an error highlights its block and disables "Save"); the 250 ms debounce in a
  unit test with a fake clock; the browser test runs as `heavy --steady`; `heavy npm
  run check` green.

### T24 — Ship as a pull request (M3)

- **Depends on**: T17b, T20
- **Files**: `studio/ship.ts`, `studio/routes/ship.ts`, `test/studio/ship.test.ts`, `spec/decisions/T24.md`
- **Agent**: `implementer` (opus, effort high: security, runs git and gh from HTTP input and pushes to GitHub)
- **Sensitive**: security (commands built from request input, pushing to the owner's repository).
- **Priority**: medium
- **Estimate**: M
- **Covers**: F12
- **Content**: `GET` and `POST /api/ship` of 06-api 6.3 and F12: the changed files from
  `git status --porcelain -- templates src/templates`, a temporary worktree from
  `origin/main` (after `git fetch origin main`) on a branch named from the context's
  clock; `node_modules` linked to the repository's (never added: files are added by
  explicit path); the changed `templates/` files copied and deleted ones removed with
  `git rm`; `src/templates/` regenerated with the worktree's own `build-templates`, then
  `--verify` and `vitest run test/templates.test.ts` there; commit with the owner's git
  identity (never set by the studio), push, `gh pr create --draft --title
  "feat(templates): …" --body` (the files and the release notice), the worktree removed
  in `finally` and the local branch deleted once pushed; `git` and `gh` paths from
  `StudioContext`, every command through `execFile` with argument arrays. The editor's "Ship" button and its confirm
  sheet live in T23's `app.js`, written against 06-api 6.3; this task adds only the
  server side.
- **Criterion**: F12.1 to F12.4, a deleted template, and the failure edge case tested
  against a temporary repository with a bare `origin` and the `gh` stub; the owner's
  working tree untouched
  (tested with an unrelated changed file); `heavy npm run check` green.

### T26 — Studio hardening found during M3 (M3)

- **Depends on**: T17b, T18, T20, T24
- **Files**: `studio/server.ts`, `studio/types.ts`, `scripts/build-templates.ts`, `test/studio/helpers.ts`, `test/studio/server.test.ts`, `test/studio/ship.test.ts`, `test/build-templates.test.ts`, `spec/decisions/T26.md`
- **Agent**: `implementer` (opus, effort high: security, request handling and file writes of the studio)
- **Sensitive**: security (request body limits, writes that could follow a symbolic link).
- **Priority**: medium
- **Estimate**: S
- **Covers**: F9, F10
- **Content**: the items found by the reviews of T17b, T20 and T24 (decision logs
  T17b D5, T20, T24 D9), as one batch:
  - [ ] `studio/server.ts`: a 413 answer sends `Connection: close`, so Node stops
    reading the rest of the body.
  - [ ] `studio/types.ts`: the `StudioContext.origin` comment says writes need
    `Origin` = `http://` + the validated `Host` (T17b D2); comment only, no type change.
  - [ ] `scripts/build-templates.ts`: writes `src/templates/<project>.ts` through a
    temporary file and a rename, and refuses a symbolic link at that path.
  - [ ] `test/studio/helpers.ts`: `send()` sets `Content-Length` on a `DELETE` body.
  - [ ] `test/studio/server.test.ts`: the port test no longer fails when the OS hands
    out port 65535.
  - [ ] `test/studio/ship.test.ts`: the `vi.mock` of `studio/store.ts` (T24 D9) is
    removed; the real store runs.
- **Criterion**: each item has a test that failed before it (the comment item aside);
  `heavy npm run check` green.

### T28 — Fixes from the M3 final review (M3)

- **Depends on**: T25
- **Files**: `test/studio/server.test.ts`, `studio/routes/index.ts`, `test/studio/list.test.ts`, `test/studio/list.browser.test.ts`, `studio/routes/render.ts`, `test/studio/render.test.ts`, `studio/ship.ts`, `test/studio/ship.test.ts`, `studio/types.ts`, `test/studio/scan.test.ts`, `spec/06-api.md`, `spec/decisions/T28.md`
- **Agent**: `implementer` (opus, effort high: security, the ship runs commands in the owner's checkout)
- **Sensitive**: security (the ship's test step and its writes into the owner's `node_modules`).
- **Priority**: high
- **Estimate**: S
- **Covers**: F10, F11, F12
- **Content**: the points of the M3 final review on `14df8d2`, as one batch:
  - [ ] `test/studio/server.test.ts` (about lines 393 and 402): the tests that start
    `node studio/server.ts` several times pass under load (a timeout of 30 s, or the
    starts run at once); blocking.
  - [ ] `studio/routes/index.ts`: the dead `placeholder` route for `GET /` is removed, and
    the tests that name it are updated.
  - [ ] `test/studio/list.test.ts`, `list.browser.test.ts`: the stale "T20 in parallel"
    stub comments go, and a test asserts a real template row on `GET /`.
  - [ ] `studio/routes/render.ts`: a template with a non-string `subject` answers 400
    `invalid_body`, not 500, with a test.
  - [ ] `studio/ship.ts`: the ship's vitest step runs with its cache off
    (`--cache=false` or a cache folder in the temporary worktree), so it never writes
    into the owner's `node_modules`, with a test.
  - [ ] `studio/types.ts`, `test/studio/scan.test.ts`: a placeholder replaces the
    owner's real GitHub handle (comment and test data only; no type change).
  - [ ] `spec/06-api.md` 6.3: the ship row lists its 409 `conflict`,
    `nothing_to_ship`, `ship_running` and 400 `invalid_body` answers, as `studio/ship.ts`
    returns them.
- **Criterion**: each code item has a test that failed before it; `heavy npm run check`
  green.

### T27 — Studio visual fixes from the M3 visual check (M3)

- **Depends on**: T22, T23
- **Files**: `studio/views/list.ts`, `studio/public/list.js`, `studio/views/editor.ts`, `studio/views/new.ts`, `studio/public/app.js`, `test/studio/list.test.ts`, `test/studio/list.browser.test.ts`, `test/studio/editor.browser.test.ts`, `spec/05-screens.md`, `spec/decisions/T27.md`
- **Agent**: `implementer` (opus, effort medium: several screens, layout judgement against the mockups)
- **Priority**: medium
- **Estimate**: M
- **Covers**: F10, F11, F12
- **Content**: the defects of the M3 visual check on `fdd410b` (screenshots at 1280 × 800
  and 390 × 844 against `spec/05-screens.md` 5.4 and the `05-studio-*` mockups), as one
  batch:
  - [ ] List: a project with no consumer shows the "no consumer found" line; code-mail
    and sender paths are shown relative to their repository, never absolute. The
    per-consumer version tag stays dropped (T22 D2): `05-screens.md` says so.
  - [ ] Editor at 390: tabs, block buttons and the breadcrumb are at least 44 px high
    (F11.8, `rules/code/frontend.md`).
  - [ ] Editor at 390: a block summary keeps readable text next to its badge (no
    two-letter cut).
  - [ ] Editor at 390: the viewer controls fit on one row, or wrap on purpose as the
    mockup shows.
  - [ ] Editor: the block with an error gets the red border of 5.4 "States".
  - [ ] Editor: a sample value the render refuses (a `ftp:` URL) shows its error on the
    field or block it comes from; Save follows F11 (sample values are not saved:
    record which rule applies).
  - [ ] Creator: only the chosen start card looks selected; the default project and theme
    are the first real ones, not `example`.
  - [ ] Ship sheet: the F12.4 release notice text is visible before Confirm when the spec
    asks for it, else recorded.
- **Criterion**: each item proven by a browser test or a screenshot at both widths named
  in `spec/decisions/T27.md`; `heavy npm run check` green.

### T25 — Studio docs and release 0.2.0 (M3)

- **Depends on**: T21, T22, T23, T24, T26, T27
- **Files**: `README.md`, `CLAUDE.md`, `CHANGELOG.md`, `src/types.ts`, `package.json`, `package-lock.json`, `test/clients/apple-mail/eml/`, `test/consumers/node/templates.test.mjs`, `spec/decisions/T25.md`
- **Agent**: `fast-implementer` (sonnet, effort low: mechanical docs, version bump and release notes)
- **Priority**: medium
- **Estimate**: S
- **Covers**: F9, F10, F11, F12
- **Content**: `README.md`: the studio (`npm run studio`, what it shows, ship, the
  roots variable) and `renderTemplate` with the Majordome magic-link example from
  `mail-kit/templates/majordome`; `CLAUDE.md`: the `studio/` rules (local only, writes
  only `templates/` and `src/templates/`, `node:http`, Basecoat) and the
  `build-templates --verify` step; version `0.2.0` as T16 did; `CHANGELOG.md`
  `## 0.2.0` (additions only, no breaking change); the `.eml` files rewritten. The tag
  is made by the loop after the integration pull request merges.
- **Criterion**: `VERSION` `0.2.0` everywhere; the README example runs as a case of
  `test/consumers/node/templates.test.mjs`; `heavy npm run check` green.

### T29 — English Majordome mails and release 0.3.0 (M3)

- **Depends on**: T25
- **Files**: `src/themes/majordome.ts`, `src/themes/index.ts`, `src/render-template.ts`, `src/templates/majordome.ts`, `templates/majordome/*-en.json`, `studio/routes/render.ts`, `test/majordome-en.test.ts`, `test/templates.test.ts`, `test/templates-majordome.test.ts`, `spec/03-features.md`, `spec/06-api.md`, `spec/11-tasks.md`, `spec/decisions/T29.md`, `README.md`, `CHANGELOG.md`, `src/types.ts`, `package.json`, `package-lock.json`, `test/clients/apple-mail/eml/`
- **Agent**: `implementer` (sonnet, effort medium)
- **Priority**: high
- **Estimate**: M
- **Covers**: F9
- **Content**: Majordome's English mails (prerequisite P1 of the Majordome app's
  English task T16): the `majordomeEn` theme (same id, `lang` `en`, English footer),
  `builtInThemeFor(id, lang)`, the language check of `renderTemplate` (F9.5), ten `-en`
  templates with the variables of their French twins, the studio picking the theme by
  the template's language, version `0.3.0`.
- **Criterion**: every `-en` template renders with `majordomeEn` and its samples with no
  French text; the French mails render as before; an `en` template with the French
  theme throws a `ContentError` on `theme`; `heavy npm run check` green.
