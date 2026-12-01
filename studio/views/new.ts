import { escapeAttribute, escapeHtml } from "../../src/escape.ts";
import type { BuiltInThemeId, SampleName } from "../../src/types.ts";
import { dataBlock } from "./editor.ts";
import { layout } from "./layout.ts";

export interface CreatorView {
  /** Every existing template, `project/id`, for the copy list and the "already used" check. */
  readonly templates: readonly { readonly project: string; readonly id: string }[];
  readonly themes: readonly BuiltInThemeId[];
  readonly samples: readonly SampleName[];
  /** The values of a refused creation, shown again with `error` under its field. */
  readonly values?: Readonly<Record<string, string>>;
  readonly error?: { readonly field: string; readonly message: string };
}

function options(values: readonly string[], selected: string | undefined): string {
  return values
    .map(
      (value) =>
        `<option value="${escapeAttribute(value)}"${value === selected ? " selected" : ""}>${escapeHtml(value)}</option>`,
    )
    .join("");
}

function errorLine(field: string, view: CreatorView): string {
  const message = view.error?.field === field ? view.error.message : "";
  return `<p class="${message ? "" : "hidden "}text-sm text-destructive" data-error-for="${field}">${escapeHtml(message)}</p>`;
}

function startOption(value: string, title: string, extra: string, checked: boolean): string {
  // `has-checked` would also match the selected <option> of the card's own select.
  return `<label class="item min-h-11 cursor-pointer has-[>input:checked]:border-primary has-[>input:checked]:bg-accent/40" data-variant="outline" data-size="sm" data-start="${value}">
<input type="radio" class="input" name="start" value="${value}"${checked ? " checked" : ""}>
<section class="min-w-0"><h3 class="font-medium">${escapeHtml(title)}</h3></section>
${extra}
</label>`;
}

/** The creator of mockup `05-studio-new`; app.js checks the form and opens the editor. */
export function creatorPage(view: CreatorView): string {
  const values = view.values ?? {};
  const projects = [...new Set(view.templates.map((template) => template.project))].sort();
  const projectValue =
    values.project ?? projects.find((project) => project !== "example") ?? projects[0];
  const isNewProject = projectValue !== undefined && !projects.includes(projectValue);
  const copies = view.templates.map((template) => `${template.project}/${template.id}`);
  const copyValue =
    values.copy ?? copies.find((copy) => copy.startsWith(`${projectValue}/`)) ?? copies[0];
  const themeValue =
    values.theme ?? view.themes.find((theme) => theme === projectValue) ?? view.themes[0];
  const start = values.start ?? (copies.length > 0 ? "copy" : "blank");
  const select = (id: string, label: string, body: string, extra = ""): string =>
    `<select id="${id}" name="${id}" class="h-11 w-full text-base sm:h-9 sm:text-sm${extra}" aria-label="${escapeAttribute(label)}">${body}</select>`;
  const body = `${dataBlock({ page: "creator", templates: view.templates })}
<h1 class="mb-6 text-2xl font-semibold tracking-tight">New template</h1>
<form class="card" data-size="sm" id="creator" novalidate>
<section class="grid gap-5">
<div class="field gap-2">
<label for="project" class="label">Project</label>
${select("project", "Project", `${options(projects, isNewProject ? "" : projectValue)}<option value=""${isNewProject || projects.length === 0 ? " selected" : ""}>New project…</option>`)}
<input id="new-project" name="newProject" type="text" class="${isNewProject || projects.length === 0 ? "" : "hidden "}h-11 font-mono sm:h-9" placeholder="kebab-case id" aria-label="New project id" autocapitalize="off" spellcheck="false" value="${escapeAttribute(isNewProject ? (projectValue ?? "") : "")}">
${errorLine("project", view)}
</div>
<div class="grid gap-5 sm:grid-cols-2">
<div class="field gap-2">
<label for="id" class="label">Id</label>
<input id="id" name="id" type="text" class="h-11 font-mono sm:h-9" autocapitalize="off" spellcheck="false" value="${escapeAttribute(values.id ?? "")}">
<p class="text-xs text-muted-foreground">Lowercase letters, digits, dashes</p>
${errorLine("id", view)}
</div>
<div class="field gap-2">
<label for="name" class="label">Name</label>
<input id="name" name="name" type="text" class="h-11 sm:h-9" maxlength="80" value="${escapeAttribute(values.name ?? "")}">
${errorLine("name", view)}
</div>
</div>
<div class="grid grid-cols-2 gap-4">
<div class="field gap-2">
<label for="theme" class="label">Theme</label>
${select("theme", "Theme", options(view.themes, themeValue))}
</div>
<div class="field gap-2">
<label for="lang" class="label">Language</label>
${select("lang", "Language", `<option value="fr"${values.lang === "en" ? "" : " selected"}>French (fr)</option><option value="en"${values.lang === "en" ? " selected" : ""}>English (en)</option>`)}
</div>
</div>
<fieldset class="grid gap-2">
<legend class="label mb-2">Start from</legend>
<div role="radiogroup" class="grid gap-2">
${startOption("blank", "Blank", "", start === "blank")}
${startOption("sample", "A sample mail", select("sample", "Sample mail", options(view.samples, values.sample), " select bg-background font-mono sm:w-56"), start === "sample")}
${copies.length > 0 ? startOption("copy", "A copy of a template", select("copy", "Template to copy", options(copies, copyValue), " select bg-background font-mono sm:w-56"), start === "copy") : ""}
</div>
${errorLine("start", view)}
</fieldset>
</section>
<footer class="hidden justify-end gap-2 border-t sm:flex">
<a href="/" class="btn" data-variant="ghost">Cancel</a>
<button type="submit" class="btn">Create</button>
</footer>
</form>`;
  return layout("New template", `<div class="mx-auto max-w-xl">${body}</div>`, {
    active: "new",
    bottomBarTop: '<button type="submit" form="creator" class="btn h-11 w-full">Create</button>',
    script: "app",
  });
}
