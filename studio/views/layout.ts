import { escapeAttribute, escapeHtml } from "../../src/escape.ts";

export interface LayoutOptions {
  /** Trusted html (built with `escapeHtml`) at the right of the top bar: "Rescan", "Save". */
  readonly actions?: string;
  /** The bottom tab bar under 640 px; default true. */
  readonly bottomBar?: boolean;
  /** Trusted html above the bottom tabs, inside the fixed bar: a full-width primary action. */
  readonly bottomBarTop?: string;
  /** The navigation entry marked current; default `templates`. */
  readonly active?: "templates" | "new" | null;
  /** Loads one module: `app` is `/app.js` (editor and creator, T23), `list` is `/list.js` (T22). */
  readonly script?: "app" | "list";
  /** The content's maximum width; default `6xl` (the list), `7xl` for the editor. */
  readonly width?: "6xl" | "7xl";
}

const icons = {
  mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  list: '<path d="M3 12h.01"/><path d="M3 18h.01"/><path d="M3 6h.01"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M8 6h13"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
} as const;

export function icon(name: keyof typeof icons, className = ""): string {
  const classAttribute = className ? ` class="${escapeAttribute(className)}"` : "";
  return `<svg${classAttribute} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
}

const widths = { "6xl": "max-w-6xl", "7xl": "max-w-7xl" } as const;

function topLink(href: string, label: string, current: boolean): string {
  const state = current ? 'data-variant="secondary" aria-current="page"' : 'data-variant="ghost"';
  return `<a href="${href}" class="btn" ${state}>${escapeHtml(label)}</a>`;
}

function tab(href: string, label: string, iconName: keyof typeof icons, current: boolean): string {
  const colour = current ? "text-primary" : "text-muted-foreground";
  const state = current ? ' aria-current="page"' : "";
  return `<a href="${href}" class="flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${colour}"${state}>${icon(iconName, "size-5")}${escapeHtml(label)}</a>`;
}

/**
 * The html shell of every studio page (mockups `05-studio-*`): viewport with
 * `viewport-fit=cover`, `/studio.css`, the top bar, `body`, and under 640 px the bottom
 * tab bar. `title` is escaped; `body` and the options' html are trusted.
 */
export function layout(title: string, body: string, options: LayoutOptions = {}): string {
  const active = options.active === undefined ? "templates" : options.active;
  const bottomBar = options.bottomBar ?? true;
  const width = widths[options.width ?? "6xl"];
  let padding = "pb-10";
  if (bottomBar) padding = options.bottomBarTop ? "pb-44 sm:pb-10" : "pb-28 sm:pb-10";
  const bar = bottomBar
    ? `<div class="fixed inset-x-0 bottom-0 z-20 border-t bg-background pb-[env(safe-area-inset-bottom)] sm:hidden">${
        options.bottomBarTop ? `<div class="px-4 pt-3 pb-2">${options.bottomBarTop}</div>` : ""
      }<nav class="grid grid-cols-2" aria-label="Main">${tab("/", "Templates", "list", active === "templates")}${tab("/new", "New", "plus", active === "new")}</nav></div>`
    : "";
  const script = options.script
    ? `<script type="module" src="/${options.script === "list" ? "list" : "app"}.js"></script>`
    : "";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escapeHtml(title)} · mail-kit studio</title>
<meta name="theme-color" content="#14213d">
<link rel="manifest" href="/manifest.webmanifest">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/icon-180.png">
<link rel="stylesheet" href="/studio.css">
${script}</head>
<body class="min-h-dvh bg-background text-foreground antialiased">
<header class="sticky top-0 z-10 border-b bg-background">
<div class="mx-auto flex h-14 ${width} items-center gap-2 px-4 sm:px-6">
<a href="/" class="flex min-h-11 items-center gap-2 font-semibold"><span class="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">${icon("mail", "size-4")}</span>mail-kit studio</a>
<nav class="ml-6 hidden items-center gap-1 sm:flex" aria-label="Main">${topLink("/", "Templates", active === "templates")}${topLink("/new", "New template", active === "new")}</nav>
<div class="ml-auto flex items-center gap-2">${options.actions ?? ""}</div>
</div>
</header>
<main class="mx-auto ${width} px-4 pt-6 ${padding} sm:px-6">
${body}
</main>
${bar}
</body>
</html>
`;
}
