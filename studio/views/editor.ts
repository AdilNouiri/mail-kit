import { escapeAttribute, escapeHtml } from "../../src/escape.ts";
import type { Template } from "../../src/types.ts";
import { icon, layout } from "./layout.ts";

const paths = {
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  ship: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M6 9v12"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
} as const;

export function svg(name: keyof typeof paths, className = ""): string {
  const classAttribute = className ? ` class="${escapeAttribute(className)}"` : "";
  return `<svg${classAttribute} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
}

/**
 * Data for app.js in a JSON block: CSP `script-src 'self'` never runs it, and `<` is
 * escaped so no value can close the element.
 */
export function dataBlock(data: unknown): string {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return `<script type="application/json" id="studio-data">${json}</script>`;
}

export interface EditorView {
  readonly template: Template;
  /** The hash of the file loaded; null for a template not saved yet. */
  readonly hash: string | null;
  /** Consumers that import it; null when the usage scan is not available. */
  readonly usedBy: readonly string[] | null;
}

const blockTypes = ["heading", "paragraph", "button", "link", "code", "note", "divider"] as const;

function textField(field: string, label: string, value: string | undefined, hint = ""): string {
  const id = `field-${field}`;
  return `<div class="field gap-2">
<label for="${id}" class="label">${escapeHtml(label)}</label>
<input id="${id}" type="text" class="h-11 sm:h-9" data-field="${field}" value="${escapeAttribute(value ?? "")}"${hint ? ` placeholder="${escapeAttribute(hint)}"` : ""}>
<p class="hidden text-sm text-destructive" data-error-for="${field}"></p>
</div>`;
}

function segmented(label: string, name: string, options: readonly [string, string][]): string {
  const buttons = options
    .map(
      ([value, text], index) =>
        `<button type="button" role="tab" class="min-h-11 sm:min-h-0" data-viewer-option="${name}" data-value="${value}" aria-selected="${index === 0}">${escapeHtml(text)}</button>`,
    )
    .join("");
  return `<div class="tabs"><div role="tablist" aria-orientation="horizontal" aria-label="${escapeAttribute(label)}" class="h-auto! sm:h-9!">${buttons}</div></div>`;
}

function usage(usedBy: readonly string[] | null): string {
  if (usedBy === null) return "";
  const text = usedBy.length === 0 ? "not used yet" : `used by ${usedBy.join(", ")}`;
  return `<span class="text-sm text-muted-foreground">${escapeHtml(text)}</span>`;
}

function dialogs(id: string): string {
  return `<dialog id="rename-dialog" class="dialog" aria-labelledby="rename-title">
<div class="card w-full max-w-md">
<header><h2 id="rename-title">Rename</h2><p>The name shown in the studio; save to keep it.</p></header>
<section><div class="field gap-2"><label for="rename-name" class="label">Name</label><input id="rename-name" type="text" class="h-11 sm:h-9" maxlength="80"></div></section>
<footer class="gap-2"><button type="button" class="btn" data-variant="outline" data-close>Cancel</button><button type="button" class="btn" data-action="rename-apply">Rename</button></footer>
</div>
</dialog>
<dialog id="delete-dialog" class="dialog" aria-labelledby="delete-title">
<div class="card w-full max-w-md">
<header><h2 id="delete-title">Delete this template</h2><p>Type <span class="font-mono">${escapeHtml(id)}</span> to delete its file.</p></header>
<section class="grid gap-2"><label for="delete-confirm" class="label">Template id</label><input id="delete-confirm" type="text" class="input h-11 font-mono sm:h-9" autocapitalize="off" spellcheck="false"><p class="hidden text-sm text-destructive" id="delete-error"></p></section>
<footer class="gap-2"><button type="button" class="btn" data-variant="outline" data-close>Cancel</button><button type="button" class="btn" data-variant="destructive" data-action="delete-apply" disabled>Delete</button></footer>
</div>
</dialog>
<dialog id="ship-sheet" class="sheet" data-side="right" aria-labelledby="ship-title">
<div class="w-full max-w-md bg-background p-6 sm:w-3/4">
<header class="gap-1"><h2 id="ship-title" class="text-lg font-semibold">Ship as a pull request</h2><p class="text-sm text-muted-foreground">These saved files go into a draft pull request on mail-kit.</p></header>
<section class="grid content-start gap-4 py-4" id="ship-body"></section>
<footer class="flex flex-col gap-2 sm:flex-row sm:justify-end"><button type="button" class="btn" data-variant="outline" data-close>Close</button><button type="button" class="btn" data-action="ship-apply" disabled>Open pull request</button></footer>
</div>
</dialog>`;
}

/** The editor of mockup `05-studio-editor`; app.js builds the block cards and variables. */
export function editorPage(view: EditorView): string {
  const { template } = view;
  const saveButton = (extra: string): string =>
    `<button type="button" class="btn ${extra}" data-action="save" disabled>Save</button>`;
  const moreMenu = `<div class="dropdown-menu" data-menu>
<button type="button" class="btn size-11 sm:size-9" data-variant="ghost" aria-label="More actions: Ship, rename, delete" aria-haspopup="menu" aria-expanded="false">${svg("more")}</button>
<div data-popover aria-hidden="true" class="right-0 left-auto min-w-44">
<div role="menu">
<button type="button" role="menuitem" class="min-h-11 sm:hidden" data-action="ship">Ship…</button>
<button type="button" role="menuitem" class="min-h-11 sm:min-h-0" data-action="rename">Rename…</button>
<button type="button" role="menuitem" class="min-h-11 sm:min-h-0" data-action="delete" data-variant="destructive">Delete…</button>
</div>
</div>
</div>`;
  const actions = `<button type="button" class="btn hidden sm:inline-flex" data-variant="outline" data-action="ship">${svg("ship")}Ship <span class="badge" data-variant="secondary" data-ship-count>…</span></button>
${saveButton("hidden sm:inline-flex")}
${moreMenu}`;
  const addMenu = blockTypes
    .map(
      (type) =>
        `<button type="button" role="menuitem" class="min-h-11 font-mono sm:min-h-0" data-add="${type}">${type}</button>`,
    )
    .join("");
  const body = `${dataBlock({ page: "editor", template, hash: view.hash })}
<div class="mb-5 flex flex-wrap items-center gap-x-3 gap-y-2">
<a href="/" class="inline-flex min-h-11 items-center text-sm text-muted-foreground sm:min-h-0">${escapeHtml(template.project)} /</a>
<h1 class="text-xl font-semibold tracking-tight" id="template-name">${escapeHtml(template.name)}</h1>
<span class="badge font-mono" data-variant="secondary">${escapeHtml(template.id)}</span>
<span class="badge" data-variant="outline">${escapeHtml(template.theme)}</span>
<span class="badge" data-variant="outline">${escapeHtml(template.lang)}</span>
${view.hash === null ? '<span class="badge" data-variant="secondary" id="unsaved-badge">not saved yet</span>' : ""}
${usage(view.usedBy)}
</div>
<div id="notice" class="mb-4 hidden" role="alert"></div>
<div class="tabs mb-4 sm:hidden"><div role="tablist" aria-orientation="horizontal" class="h-auto! w-full" id="phone-tabs">
<button type="button" role="tab" class="min-h-11" aria-selected="true" aria-controls="panel-edit" data-panel="edit">Edit</button>
<button type="button" role="tab" class="min-h-11" aria-selected="false" aria-controls="panel-preview" data-panel="preview">Preview</button>
</div></div>
<div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_652px] lg:items-start">
<div class="grid min-w-0 gap-4" id="panel-edit" role="tabpanel">
<section class="card" data-size="sm">
<header><h2>Message</h2></header>
<section class="grid gap-4">
${textField("subject", "Subject", template.subject)}
${textField("preheader", "Preheader", template.preheader)}
${textField("footerReason", "Footer reason", template.footerReason, "Why the reader gets this mail")}
</section>
</section>
<div class="flex items-center justify-between pt-2">
<h2 class="text-sm font-medium">Blocks <span class="text-muted-foreground" id="block-count"></span></h2>
</div>
<div class="grid gap-4" id="blocks"></div>
<div class="dropdown-menu w-full" data-menu>
<button type="button" class="btn h-11 w-full sm:h-9" data-variant="outline" aria-haspopup="menu" aria-expanded="false" id="add-block">${icon("plus")}Add block</button>
<div data-popover aria-hidden="true"><div role="menu">${addMenu}</div></div>
</div>
<section class="card" data-size="sm">
<header><h2>Variables</h2><p>Samples feed the viewer and the tests</p></header>
<section class="grid gap-3" id="variables"></section>
</section>
</div>
<section class="card min-w-0 gap-4 max-sm:hidden lg:sticky lg:top-20" data-size="sm" id="panel-preview" role="tabpanel">
<header>
<h2 class="max-sm:sr-only">Viewer</h2>
<div class="card-action flex flex-wrap gap-2 max-sm:col-span-2 max-sm:col-start-1 max-sm:flex-nowrap max-sm:justify-between" id="viewer-controls">
${segmented("Color scheme", "scheme", [
  ["light", "Light"],
  ["dark", "Dark"],
])}
${segmented("Width", "width", [
  ["600", "600"],
  ["390", "390"],
])}
${segmented("Part", "part", [
  ["html", "HTML"],
  ["text", "Text"],
])}
</div>
</header>
<section>
<div class="overflow-hidden rounded-lg border bg-muted" id="viewer-box">
<iframe id="viewer-frame" sandbox="" title="Rendered mail" class="mx-auto block h-[640px] w-[600px] max-w-full border-0 bg-background"></iframe>
<pre id="viewer-text" class="hidden h-[640px] overflow-auto bg-background p-4 font-mono text-xs whitespace-pre-wrap"></pre>
</div>
</section>
<footer class="grid gap-2 text-xs text-muted-foreground">
<div class="flex flex-wrap items-center gap-2" id="checks"></div>
<ul class="grid gap-1 text-sm text-destructive" id="error-list"></ul>
</footer>
</section>
</div>
${dialogs(template.id)}`;
  return layout(template.name, body, {
    actions,
    bottomBarTop: saveButton("h-11 w-full"),
    script: "app",
    width: "7xl",
  });
}
