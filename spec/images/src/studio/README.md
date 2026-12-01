# Studio mockups

Static html of the studio's screens (spec section 5.4), styled with Basecoat over Tailwind
CSS and the shared `theme.css` (copied unchanged from `frontend/theme.css` of the
claude-memory repository). No script, no external resource.

- `mockup.input.css`: Tailwind CSS, `@import "basecoat-css"` (the package's default
  export, `dist/basecoat.css`, as <https://basecoatui.com/installation> gives it), then
  `theme.css`.
- `mockup.css`: built from it; commit it with the html.
- `viewer-mail.html`: the Majordome magic-link mail (`samples["magic-link"]("fr")`) as
  `renderMail` returns it, with its logo and font URLs pointed at `../assets/` so the
  mockup loads nothing from the network.
- `05-studio-editor-phone.html`: the editor at phone width with the Preview tab selected;
  the other screens are one responsive file each.

## Build `mockup.css`

The packages go into a new empty folder outside the repository; the sources are copied
next to them, because Tailwind resolves `@import` from the input file's folder.

```sh
studio="$PWD/spec/images/src/studio"   # from the repository root
build="$(mktemp -d)"
cd "$build"
npm init -y >/dev/null
npm install --no-audit --no-fund basecoat-css@1.3.0 tailwindcss@4.3.5 @tailwindcss/cli@4.3.5
cp "$studio"/*.html "$studio/mockup.input.css" "$studio/theme.css" "$build/"
./node_modules/.bin/tailwindcss -i "$build/mockup.input.css" -o "$build/mockup.css" --minify
cp "$build/mockup.css" "$studio/mockup.css"
cd - >/dev/null && rm -rf "$build"
```

## Regenerate `viewer-mail.html`

```sh
node --input-type=module -e '
import { renderMail } from "./src/index.ts";
import { majordome } from "./src/themes/majordome.ts";
import { samples } from "./src/samples.ts";
import fs from "node:fs";
const html = renderMail(majordome, samples["magic-link"]("fr")).html
  .replace("https://majordomeapp.fr/media/mail-logo.png", "../assets/majordome-logo@2x.png")
  .replaceAll("https://majordomeapp.fr/fonts/", "../assets/");
fs.writeFileSync("spec/images/src/studio/viewer-mail.html", html);'
```

## Render the images

Headless only, light scheme, with `$MOCKUP_CHROME` when set, else Playwright's
`chrome-headless-shell` (`npx playwright install chromium-headless-shell`), as
`../render-mockups.sh` does; never Google Chrome (`$CCS_TEST_CHROME` is a test-browser
launcher, not a screenshot tool). `--virtual-time-budget` waits for the iframe and fonts
before the screenshot; without it a shot can catch the page half styled.

```sh
studio="$PWD/spec/images/src/studio"; out="$PWD/spec/images"
chrome="${MOCKUP_CHROME:-$(find "$HOME/Library/Caches/ms-playwright" -name chrome-headless-shell -type f | sort | tail -1)}"
shot() { # html size png
  profile="$(mktemp -d)"
  "$chrome" --headless --mute-audio --disable-gpu --hide-scrollbars --user-data-dir="$profile" \
    --blink-settings=preferredColorScheme=1 --virtual-time-budget=3000 \
    --window-size="$2" --screenshot="$3" "file://$studio/$1" >/dev/null 2>&1
  rm -rf "$profile"
}
for name in list editor new; do
  phone="05-studio-$name.html"
  [ -f "$studio/05-studio-$name-phone.html" ] && phone="05-studio-$name-phone.html"
  shot "05-studio-$name.html" 1280,800 "$out/05-studio-$name.png"
  shot "$phone" 390,844 "$out/05-studio-$name-phone.png"
done
```
