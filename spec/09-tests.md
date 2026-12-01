# 9. Tests

- **Single check command**: `heavy npm run check` = `biome check`, `tsc --noEmit`,
  `vitest run` (unit and lint tests), the Worker fixture under
  `@cloudflare/vitest-plugin`, the Node fixture under `node --test`, then
  `npm run preview` and the pixel comparison of F2.7. Non-zero on any failure. Every task
  makes it pass.
- **Levels**:
  - Unit: `defineTheme` (F1), each block and the layout (F2), the text part (F3).
  - Lint: the F4 rules over every built-in theme × sample mail, as plain string and
    parsed checks.
  - Render: headless Chromium screenshots of the preview at both sizes and both schemes;
    F4.3 and F4.4 read computed styles and `scrollWidth` in the page; F2.7 compares with
    the mockups.
  - Consumer: the Worker and Node fixtures import the built `dist/` (F6); the Node
    fixture runs on the Mac's Node 24 and again on Node 22 (F6.3, T10).
  - Templates (M3): `renderTemplate` unit tests (F9.1 to F9.5); every registry template
    with its samples through the F4 lint rules (F9.7); `build-templates --verify` and the
    invalid-file cases (F9.6, F9.8); the Majordome seed compared, per code branch,
    with `renderMail` on the theme input and content its code mails build, captured as
    fixtures with fictitious values and rendered by the current `src/` (F9.9).
  - Studio (M3): server tests on a random port with a temporary copy of `templates/`
    and temporary git repositories for the scan and the ship (a bare repository as
    `origin`, `gh` replaced by a stub on `PATH`), never the owner's repositories or
    GitHub; browser tests in headless Chromium for the list and the editor at 1280 × 800,
    390 × 844, 375 × 667 and 360 × 740 (sideways scroll, 16 px fields, 44 px targets,
    F10.7, F11.8), and the live viewer (F11.1, F11.2). They run on the Mac only, in
    `heavy npm run check`, like the other browser tests (decision 12).
  - Clients (M2), all emulated (F8, decision 14): Gmail web and Outlook.com in the
    headless test Chrome, Apple Mail in Playwright's WebKit; not part of the check
    command, except the `.eml` freshness check `node test/clients/run.ts --verify` (F8.8).
- **Where each test runs** (decision 12): GitHub CI runs only the quick check, one Linux
  job of `.github/workflows/check.yml` (T9) on pull requests and `workflow_dispatch`,
  never on push: `npm ci`, `npx biome ci`, `npx tsc --noEmit`, and `npx vitest run`
  with `--exclude` for the browser files `test/lint/browser.test.ts`,
  `test/lint/code-width.test.ts`, `test/mockup-match.test.ts` and
  `test/preview.test.ts`. Those files, the Worker and Node consumer fixtures (they build
  and pack `dist/`), the Node 22 run of the Node fixture (T10), `npm run preview` and the
  mockup comparison run only on the Mac, in `heavy npm run check`: `open-pr` before the
  `ci` label, the integrator before each push of `claude/mail-kit`, and `after-merge`.
  No browser is installed on GitHub.
- **Test data**: the sample mails of `src/samples.ts` and fixtures with `example.com`
  addresses and fictitious tokens (`EXAMPLE-TOKEN-1234`); never a real address or token.
- **System and GUI tests**: Apple Mail runs only through `sandbox run -- <command>`
  (`rules/tools/test-sandbox.md`), never on the Host; the Windows VM is started and
  stopped by Claude.
- **Test browsers**: the screenshots start `process.env.CCS_TEST_CHROME` when set, else
  Playwright's `chromium-headless-shell`, always headless, never Google Chrome.
- Every acceptance criterion has at least one test, named after its identifier (`F3.2`);
  F8.3 to F8.6 are checked by the M2 verification report.
- **Timing**: nothing in mail-kit depends on time; rendering is pure (F2.8). The screenshot
  step waits for the page's `load` event and fonts (`document.fonts.ready`), never a fixed
  delay; it runs as `heavy --steady`.
