import { escapeAttribute, escapeHtml } from "../../src/escape.ts";
import type {
  CodeMail,
  OtherSender,
  ProjectRows,
  RootStatus,
  ScanWarning,
  TemplateRow,
  TemplatesData,
} from "../types.ts";
import { icon, layout } from "./layout.ts";

const rescanIcon =
  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/></svg>';

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

function scannedLabel(scannedAt: string | null): string {
  if (scannedAt === null) return "not scanned yet";
  const date = new Date(scannedAt);
  if (Number.isNaN(date.getTime())) return "scanned";
  const pad = (value: number): string => String(value).padStart(2, "0");
  return `scanned ${pad(date.getUTCDate())} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}, ${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())} UTC`;
}

function badge(text: string, variant = "outline", extra = ""): string {
  const classAttribute = extra ? ` class="badge ${escapeAttribute(extra)}"` : ' class="badge"';
  const variantAttribute = variant ? ` data-variant="${variant}"` : "";
  return `<span${classAttribute}${variantAttribute}>${escapeHtml(text)}</span>`;
}

function templateRow(project: string, row: TemplateRow): string {
  const href = `/t/${encodeURIComponent(project)}/${encodeURIComponent(row.id)}`;
  const usage = row.usedBy.length === 0 ? "not used yet" : `used by ${row.usedBy.join(", ")}`;
  return `<a href="${href}" class="item min-h-11" data-size="sm">
<section class="min-w-0">
<h3 class="font-medium">${escapeHtml(row.name)}</h3>
<p class="font-mono text-xs break-all">${escapeHtml(row.id)} · ${plural(row.variables, "variable")}</p>
</section>
<aside class="flex basis-full flex-wrap items-center gap-1.5 sm:basis-auto">
${row.changed ? badge("changed", "") : ""}${badge(row.theme)}${badge(row.lang)}<span class="text-xs text-muted-foreground sm:w-40 sm:text-right">${escapeHtml(usage)}</span>
</aside>
</a>`;
}

function projectCard(project: ProjectRows, consumers: ReadonlySet<string>): string {
  const pending =
    project.templates.length > 0 && project.templates.every((row) => row.usedBy.length === 0);
  const noConsumer = pending && !consumers.has(project.id);
  const rows = project.templates.map((row) => templateRow(project.id, row)).join("\n<hr>\n");
  return `<section class="card" data-size="sm" data-project="${escapeAttribute(project.id)}">
<header>
<h2>${escapeHtml(project.id)}</h2>
<p>${plural(project.templates.length, "template")}${noConsumer ? " · no consumer found" : ""}</p>
${pending ? `<div class="card-action">${badge("adoption pending", "outline", "border-warning/40 text-warning")}</div>` : ""}
</header>
<section class="px-2!">
<div class="item-group gap-0!">
${rows}
</div>
</section>
</section>`;
}

function codeRow(mail: CodeMail): string {
  const subject =
    mail.subject === null
      ? '<p class="italic">subject built at run time</p>'
      : `<p>${escapeHtml(mail.subject)}</p>`;
  return `<div class="item" data-size="sm">
<section class="min-w-0">
<h3 class="font-mono text-xs font-normal break-all">${escapeHtml(`${mail.file}:${mail.line}`)}</h3>
${subject}
</section>
<aside class="hidden sm:flex">${badge("not editable here")}</aside>
</div>`;
}

function codeCard(repository: string, mails: readonly CodeMail[]): string {
  return `<section class="card bg-muted/50" data-size="sm" data-code-project="${escapeAttribute(repository)}">
<header>
<h2>${escapeHtml(`In code · ${repository}`)}</h2>
<p>${plural(mails.length, "renderMail call")} · not editable here</p>
</header>
<section class="px-2!">
<div class="item-group gap-0!">
${mails.map(codeRow).join("\n<hr>\n")}
</div>
</section>
</section>`;
}

function codeCards(codeMails: readonly CodeMail[]): string {
  const byRepository = new Map<string, CodeMail[]>();
  for (const mail of codeMails) {
    const group = byRepository.get(mail.repository);
    if (group) group.push(mail);
    else byRepository.set(mail.repository, [mail]);
  }
  return [...byRepository]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([repository, mails]) => codeCard(repository, mails))
    .join("\n");
}

/** The repository's path under the scan root that holds it, never the absolute path. */
function shownPath(path: string, roots: readonly RootStatus[], fallback: string): string {
  let best = "";
  for (const root of roots) {
    const prefix = root.path.replace(/\/+$/, "");
    if (path.startsWith(`${prefix}/`) && prefix.length > best.length) best = prefix;
  }
  if (best === "") return fallback;
  return path.slice(best.length + 1).replace(/\/+$/, "") || fallback;
}

function senderRow(sender: OtherSender, roots: readonly RootStatus[]): string {
  return `<div class="item" data-size="sm">
<section class="min-w-0">
<h3 class="font-medium">${escapeHtml(sender.name)}</h3>
<p class="font-mono text-xs break-all">${escapeHtml(shownPath(sender.path, roots, sender.name))}</p>
</section>
<aside class="flex flex-wrap gap-1.5">${sender.dependencies.map((name) => badge(name, "secondary", "font-mono")).join("")}</aside>
</div>`;
}

function sendersCard(senders: readonly OtherSender[], roots: readonly RootStatus[]): string {
  if (senders.length === 0) return "";
  return `<section class="card" data-size="sm" id="other-senders">
<header>
<h2>Sends mail without mail-kit</h2>
<p>${plural(senders.length, "repository").replace("repositorys", "repositories")}</p>
</header>
<section class="px-2!">
<div class="item-group gap-0!">
${senders.map((sender) => senderRow(sender, roots)).join("\n<hr>\n")}
</div>
</section>
</section>`;
}

function noteLines(roots: readonly RootStatus[], warnings: readonly ScanWarning[]): string {
  const lines = [
    ...roots.filter((root) => !root.found).map((root) => `root not found: ${root.path}`),
    ...warnings.map((warning) => `${warning.name}: ${warning.message}`),
  ];
  if (lines.length === 0) return "";
  return `<ul class="grid gap-1 text-sm text-muted-foreground" id="scan-notes">${lines
    .map((line) => `<li class="break-all">${escapeHtml(line)}</li>`)
    .join("")}</ul>`;
}

const rescanForm = `<form id="rescan-form" method="post" action="/api/scan"><button type="submit" class="btn size-11 sm:size-auto" data-variant="outline" id="rescan" aria-label="Rescan">${rescanIcon}<span class="hidden sm:inline">Rescan</span></button></form>
<a href="/new" class="btn hidden sm:inline-flex">${icon("plus")}New template</a>`;

/** The list page `GET /` (mockup `05-studio-list`), from the data of `GET /api/templates`. */
export function renderList(data: TemplatesData): string {
  const count = data.projects.reduce((sum, project) => sum + project.templates.length, 0);
  const summary = `${plural(count, "template")} · ${plural(data.projects.length, "project")} · ${scannedLabel(data.scannedAt)}`;
  const consumers = new Set([
    ...data.projects.flatMap((project) => project.templates.flatMap((row) => row.usedBy)),
    ...data.codeMails.map((mail) => mail.repository),
  ]);
  const projects =
    data.projects.length === 0
      ? '<section class="card" data-size="sm"><header><h2>No templates yet</h2><p>Create the first one with New template.</p></header></section>'
      : data.projects.map((project) => projectCard(project, consumers)).join("\n");
  const side = [codeCards(data.codeMails), sendersCard(data.otherSenders, data.roots)]
    .filter((part) => part !== "")
    .join("\n");
  const notes = noteLines(data.roots, data.warnings);
  const body = `<div class="mb-6">
<h1 class="text-2xl font-semibold tracking-tight">Templates</h1>
<p class="mt-1 text-sm text-muted-foreground" id="summary">${escapeHtml(summary)}</p>
<p class="mt-1 hidden text-sm text-destructive" id="rescan-status" role="status"></p>
</div>
<div class="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start">
<div class="grid grid-cols-1 gap-6">
${projects}
</div>
<div class="grid grid-cols-1 gap-6">
${side}
${notes}
</div>
</div>`;
  return layout("Templates", body, { actions: rescanForm, script: "list" });
}
