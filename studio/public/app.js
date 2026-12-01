// The editor, creator and live viewer (T23): plain browser ES module, no framework, no dependency.

export const RENDER_DELAY = 250;
const SIZE_WARNING = 60 * 1024;
const MIN_CONTRAST = 4.5;
const ID_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const PLACEHOLDER = /\{\{([a-zA-Z][a-zA-Z0-9]{0,39})\}\}/g;
// Basecoat draws a card's edge with a ring, not a border.
const INVALID_CARD = ["ring-2", "ring-destructive"];
const BLOCK_DEFAULTS = {
  heading: { text: "" },
  paragraph: { content: "" },
  button: { label: "", url: "" },
  link: { lead: "", url: "" },
  code: { code: "" },
  note: { content: "" },
  divider: {},
};

/** Calls `fn` once `wait` ms after the last call; `timers` is injectable for a fake clock. */
export function debounce(fn, wait, timers = globalThis) {
  let handle = null;
  const debounced = (...args) => {
    if (handle !== null) timers.clearTimeout(handle);
    handle = timers.setTimeout(() => {
      handle = null;
      fn(...args);
    }, wait);
  };
  debounced.cancel = () => {
    if (handle !== null) timers.clearTimeout(handle);
    handle = null;
  };
  return debounced;
}

/** The string fields of a block that may hold placeholders (section 4.5). */
export function blockStrings(block) {
  const runs = (content) => {
    if (typeof content === "string") return [content];
    if (!Array.isArray(content)) return [];
    return content.flatMap((run) => {
      if (typeof run === "string") return [run];
      if (run && typeof run === "object") {
        return [run.bold, run.text, run.url].filter((part) => typeof part === "string");
      }
      return [];
    });
  };
  switch (block.type) {
    case "heading":
      return [block.text];
    case "paragraph":
    case "note":
      return runs(block.content);
    case "button":
      return [block.label, block.url];
    case "link":
      return [block.lead, block.url];
    case "code":
      return [block.code];
    default:
      return [];
  }
}

function namesIn(text) {
  if (typeof text !== "string") return [];
  return [...text.matchAll(PLACEHOLDER)].map((match) => match[1]);
}

/**
 * Where each name is used (F11.4): `message` for the subject, preheader or footer reason,
 * `blocks` the number of blocks (a `when` counts). `undeclared` are names typed but not
 * declared, `unused` declared names nothing uses.
 */
export function variableUsage(template) {
  const usage = new Map();
  const entry = (name) => {
    if (!usage.has(name)) usage.set(name, { message: false, blocks: 0 });
    return usage.get(name);
  };
  for (const field of ["subject", "preheader", "footerReason"]) {
    for (const name of namesIn(template[field])) entry(name).message = true;
  }
  for (const block of template.blocks ?? []) {
    const names = new Set(blockStrings(block).flatMap(namesIn));
    if (typeof block.when === "string" && block.when !== "") names.add(block.when);
    for (const name of names) entry(name).blocks += 1;
  }
  const declared = (template.variables ?? []).map((variable) => variable.name);
  return {
    usage,
    undeclared: [...usage.keys()].filter((name) => !declared.includes(name)),
    unused: declared.filter((name) => !usage.has(name)),
  };
}

export function usageLabel(use) {
  if (!use) return "unused";
  const parts = [];
  if (use.message) parts.push("the message");
  if (use.blocks > 0) parts.push(`${use.blocks} ${use.blocks === 1 ? "block" : "blocks"}`);
  return `used in ${parts.join(" and ")}`;
}

// DOM helpers.

const icons = {
  check: '<path d="M20 6 9 17l-5-5"/>',
  alert:
    '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
  more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
};

function icon(name, className = "") {
  const holder = document.createElement("template");
  holder.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`;
  const svg = holder.content.firstChild;
  if (className) svg.setAttribute("class", className);
  return svg;
}

/** Builds an element; text goes through `textContent`, never html. */
function h(tag, props = {}, ...children) {
  const element = document.createElement(tag);
  let value;
  for (const [key, prop] of Object.entries(props)) {
    if (prop === undefined || prop === null || prop === false) continue;
    if (key === "class") element.className = prop;
    else if (key === "text") element.textContent = prop;
    else if (key === "value") value = prop;
    else if (key === "checked") element.checked = Boolean(prop);
    else if (key.startsWith("on")) element.addEventListener(key.slice(2), prop);
    else element.setAttribute(key, prop === true ? "" : String(prop));
  }
  for (const child of children.flat()) {
    if (child !== null && child !== undefined && child !== false) element.append(child);
  }
  if (value !== undefined) element.value = value;
  return element;
}

/** Never rejects: a studio that does not answer is `{ status: 0, ok: false }`. */
async function requestJson(method, path, body) {
  let response;
  let text;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? {} : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    text = await response.text();
  } catch {
    return { status: 0, ok: false, data: null };
  }
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  return { status: response.status, ok: response.ok, data };
}

function errorMessage(result) {
  if (result.status === 0) return "The studio did not answer; is it still running?";
  return result.data?.error?.message ?? `The studio answered ${result.status}.`;
}

function setupMenus() {
  const closeAll = (except) => {
    for (const menu of document.querySelectorAll("[data-menu]")) {
      if (menu === except) continue;
      menu.querySelector("[data-popover]")?.setAttribute("aria-hidden", "true");
      menu
        .querySelector("[aria-haspopup], [aria-expanded]")
        ?.setAttribute("aria-expanded", "false");
    }
  };
  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-menu] > button");
    if (trigger) {
      const menu = trigger.parentElement;
      const popover = menu.querySelector("[data-popover]");
      const open = popover.getAttribute("aria-hidden") === "true";
      closeAll(menu);
      popover.setAttribute("aria-hidden", open ? "false" : "true");
      trigger.setAttribute("aria-expanded", String(open));
      return;
    }
    closeAll(event.target.closest("[data-popover]")?.closest("[data-menu]") ?? null);
    if (event.target.closest('[role="menuitem"]')) closeAll(null);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeAll(null);
  });
}

function setupDialogs() {
  for (const dialog of document.querySelectorAll("dialog")) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog || event.target.closest("[data-close]")) dialog.close();
    });
  }
}

// The editor.

function startEditor(data) {
  const state = structuredClone(data.template);
  const path = `/api/templates/${encodeURIComponent(state.project)}/${encodeURIComponent(state.id)}`;
  let hash = data.hash;
  let dirty = hash === null;
  let saving = false;
  let revision = 0;
  let leaving = false;
  let renderErrors = [];
  let saveErrors = [];
  let lastRender = null;
  let renderSequence = 0;
  let nextKey = 0;
  const keys = state.blocks.map(() => nextKey++);
  const expanded = new Set(keys.slice(0, 1));
  const view = { scheme: "light", width: "600", part: "html" };

  const blocksBox = document.getElementById("blocks");
  const variablesBox = document.getElementById("variables");
  const frame = document.getElementById("viewer-frame");
  const textView = document.getElementById("viewer-text");
  const checks = document.getElementById("checks");
  const errorList = document.getElementById("error-list");
  const notice = document.getElementById("notice");
  const saveButtons = [...document.querySelectorAll('[data-action="save"]')];

  const render = async () => {
    const sequence = ++renderSequence;
    const result = await requestJson("POST", "/api/render", { template: state });
    if (sequence !== renderSequence) return;
    if (!result.ok) {
      renderErrors = [{ field: "render", message: errorMessage(result) }];
    } else {
      lastRender = result.data;
      renderErrors = result.data.errors;
      if (result.data.viewer) {
        frame.srcdoc = result.data.viewer[view.scheme];
        textView.textContent = result.data.text;
      }
    }
    document.body.dataset.renders = String(sequence);
    showChecks();
    showErrors();
  };
  const scheduleRender = debounce(render, RENDER_DELAY);

  const changed = () => {
    revision += 1;
    dirty = true;
    saveErrors = [];
    syncVariables();
    updateSave();
    scheduleRender();
  };

  // Message fields.
  for (const input of document.querySelectorAll("input[data-field]")) {
    input.addEventListener("input", () => {
      const field = input.dataset.field;
      if (input.value === "" && field !== "subject") delete state[field];
      else state[field] = input.value;
      changed();
    });
  }

  // Blocks.
  const summary = (block) => {
    switch (block.type) {
      case "button":
        return `${block.label} → ${block.url}`;
      case "link":
        return `${block.lead} ${block.url}`;
      case "divider":
        return "";
      default:
        return blockStrings(block).join(" ");
    }
  };

  const fieldBox = (id, label, control, field) =>
    h(
      "div",
      { class: "field gap-2" },
      h("label", { for: id, class: "label", text: label }),
      control,
      h("p", { class: "hidden text-sm text-destructive", "data-error-for": field }),
    );

  const textInput = (index, key, field, label, extra = {}) => {
    const id = `b${key}-${field}`;
    const input = h("input", {
      id,
      type: "text",
      class: "h-11 w-full sm:h-9",
      "data-block-field": field,
      value: state.blocks[index][field] ?? "",
      ...extra,
      oninput: () => {
        state.blocks[index][field] = input.value;
        refreshSummary(index);
        changed();
      },
    });
    return fieldBox(id, label, input, field);
  };

  const runsEditor = (index) => {
    const block = state.blocks[index];
    const runs = typeof block.content === "string" ? [block.content] : [...block.content];
    const store = () => {
      block.content = runs.length === 1 && typeof runs[0] === "string" ? runs[0] : [...runs];
    };
    const kindOf = (run) => {
      if (typeof run === "string") return "text";
      return "bold" in run ? "bold" : "link";
    };
    const rows = runs.map((run, runIndex) => {
      const kind = kindOf(run);
      const textOf = () => {
        if (typeof run === "string") return run;
        return kind === "bold" ? run.bold : run.text;
      };
      const setText = (value) => {
        if (kind === "text") runs[runIndex] = value;
        else if (kind === "bold") runs[runIndex] = { bold: value };
        else runs[runIndex] = { text: value, url: runs[runIndex].url };
        store();
        refreshSummary(index);
        changed();
      };
      const textField = h("input", {
        type: "text",
        class: "input h-11 min-w-0 flex-1 sm:h-9",
        "aria-label": `Run ${runIndex + 1} text`,
        value: textOf(),
        oninput: (event) => setText(event.target.value),
      });
      const kindSelect = h(
        "select",
        {
          class: "select h-11 w-24 text-base sm:h-9 sm:text-sm",
          "aria-label": `Run ${runIndex + 1} kind`,
          value: kind,
          onchange: (event) => {
            const text = textOf();
            const next = event.target.value;
            if (next === "text") runs[runIndex] = text;
            else if (next === "bold") runs[runIndex] = { bold: text };
            else runs[runIndex] = { text, url: "" };
            store();
            renderBlocks();
            changed();
          },
        },
        h("option", { value: "text", text: "text" }),
        h("option", { value: "bold", text: "bold" }),
        h("option", { value: "link", text: "link" }),
      );
      const remove =
        runs.length > 1
          ? h(
              "button",
              {
                type: "button",
                class: "btn size-11 sm:size-9",
                "data-variant": "ghost",
                "aria-label": `Remove run ${runIndex + 1}`,
                onclick: () => {
                  runs.splice(runIndex, 1);
                  store();
                  renderBlocks();
                  changed();
                },
              },
              icon("x"),
            )
          : null;
      const url =
        kind === "link"
          ? h("input", {
              type: "text",
              inputmode: "url",
              class: "input h-11 w-full sm:h-9",
              placeholder: "https://",
              "aria-label": `Run ${runIndex + 1} URL`,
              value: run.url,
              oninput: (event) => {
                runs[runIndex] = { text: runs[runIndex].text, url: event.target.value };
                store();
                changed();
              },
            })
          : null;
      return h(
        "div",
        { class: "grid gap-2", "data-run": runIndex },
        h("div", { class: "flex items-center gap-2" }, kindSelect, textField, remove),
        url,
      );
    });
    const add = h(
      "button",
      {
        type: "button",
        class: "btn h-11 sm:h-9",
        "data-variant": "outline",
        onclick: () => {
          runs.push("");
          store();
          renderBlocks();
          changed();
        },
      },
      icon("plus"),
      "Add run",
    );
    return h(
      "div",
      { class: "field gap-2", "data-block-field": "content" },
      h("span", { class: "label", text: "Text runs" }),
      ...rows,
      h("div", {}, add),
      h("p", { class: "hidden text-sm text-destructive", "data-error-for": "content" }),
    );
  };

  const blockFields = (index, key) => {
    const block = state.blocks[index];
    switch (block.type) {
      case "heading":
        return [textInput(index, key, "text", "Text")];
      case "paragraph":
      case "note":
        return [runsEditor(index)];
      case "button": {
        const fallback = h("input", {
          type: "checkbox",
          class: "input",
          id: `b${key}-fallback`,
          "data-block-field": "fallback",
          checked: block.fallback !== false,
          onchange: () => {
            if (fallback.checked) delete block.fallback;
            else block.fallback = false;
            changed();
          },
        });
        return [
          textInput(index, key, "label", "Label"),
          textInput(index, key, "url", "URL", { inputmode: "url" }),
          h(
            "label",
            { class: "label flex min-h-11 items-center gap-2 font-normal sm:min-h-0" },
            fallback,
            "Fallback link under the button",
          ),
        ];
      }
      case "link":
        return [
          textInput(index, key, "lead", "Lead"),
          textInput(index, key, "url", "URL", { inputmode: "url" }),
        ];
      case "code": {
        const id = `b${key}-group`;
        const group = h("input", {
          id,
          type: "number",
          min: "0",
          max: "6",
          class: "h-11 w-full sm:h-9",
          "data-block-field": "group",
          value: block.group === undefined ? "" : String(block.group),
          oninput: () => {
            if (group.value === "") delete block.group;
            else block.group = Number(group.value);
            changed();
          },
        });
        return [
          textInput(index, key, "code", "Code", { class: "h-11 w-full font-mono sm:h-9" }),
          fieldBox(id, "Group every", group, "group"),
        ];
      }
      default:
        return [];
    }
  };

  const whenSelect = (index, key) => {
    const block = state.blocks[index];
    const id = `b${key}-when`;
    const select = h(
      "select",
      {
        id,
        class: "h-11 w-full text-base sm:h-9 sm:text-sm",
        "data-block-field": "when",
        "data-when": "",
        value: block.when ?? "",
        onchange: () => {
          if (select.value === "") delete block.when;
          else block.when = select.value;
          renderBlocks();
          changed();
        },
      },
      h("option", { value: "", text: "always" }),
      state.variables.map((variable) => h("option", { value: variable.name, text: variable.name })),
    );
    return fieldBox(id, "Shown when", select, "when");
  };

  const move = (index, offset) => {
    const target = index + offset;
    if (target < 0 || target >= state.blocks.length) return;
    [state.blocks[index], state.blocks[target]] = [state.blocks[target], state.blocks[index]];
    [keys[index], keys[target]] = [keys[target], keys[index]];
    renderBlocks();
    changed();
  };

  const remove = (index) => {
    state.blocks.splice(index, 1);
    const [key] = keys.splice(index, 1);
    expanded.delete(key);
    renderBlocks();
    changed();
  };

  const blockCard = (block, index) => {
    const key = keys[index];
    const open = expanded.has(key);
    const menu = h(
      "div",
      { class: "dropdown-menu", "data-menu": "" },
      h(
        "button",
        {
          type: "button",
          class: "btn size-11 sm:size-9",
          "data-variant": "ghost",
          "aria-label": `Block ${index + 1} actions`,
          "aria-haspopup": "menu",
          "aria-expanded": "false",
        },
        icon("more"),
      ),
      h(
        "div",
        { "data-popover": "", "aria-hidden": "true", class: "right-0 left-auto min-w-36" },
        h(
          "div",
          { role: "menu" },
          h("button", {
            type: "button",
            role: "menuitem",
            class: "min-h-11 sm:min-h-0",
            text: "Move up",
            disabled: index === 0,
            onclick: () => move(index, -1),
          }),
          h("button", {
            type: "button",
            role: "menuitem",
            class: "min-h-11 sm:min-h-0",
            text: "Move down",
            disabled: index === state.blocks.length - 1,
            onclick: () => move(index, 1),
          }),
          h("button", {
            type: "button",
            role: "menuitem",
            class: "min-h-11 sm:min-h-0",
            "data-variant": "destructive",
            text: "Delete",
            onclick: () => remove(index),
          }),
        ),
      ),
    );
    const fields = h(
      "section",
      { class: `${open ? "" : "hidden "}grid gap-4 sm:grid-cols-[minmax(0,1fr)_10rem]` },
      h("div", { class: "grid min-w-0 gap-4" }, blockFields(index, key)),
      whenSelect(index, key),
    );
    const toggle = h(
      "button",
      {
        type: "button",
        class: "btn size-11 sm:size-9",
        "data-variant": "ghost",
        "aria-label": open ? "Collapse" : "Expand",
        "aria-expanded": String(open),
        onclick: () => setExpanded(index, !expanded.has(keys[index])),
      },
      icon("chevron", open ? "rotate-180" : ""),
    );
    return h(
      "section",
      { class: "card", "data-size": "sm", "data-block": index },
      h(
        "header",
        { class: "flex! items-center justify-between gap-2" },
        h(
          "div",
          {
            class:
              "flex min-h-9 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap",
          },
          h("span", { class: "badge font-mono", "data-variant": "secondary", text: block.type }),
          h("h3", {
            class:
              "min-w-0 truncate text-sm font-normal text-muted-foreground max-sm:order-last max-sm:basis-full",
            "data-summary": "",
            text: summary(block),
          }),
          block.when
            ? h("span", {
                class: "badge font-mono",
                "data-variant": "outline",
                text: `when ${block.when}`,
              })
            : null,
        ),
        h("div", { class: "flex shrink-0 gap-1" }, menu, toggle),
      ),
      fields,
      h("p", { class: "hidden text-sm text-destructive", "data-error-for": "block" }),
    );
  };

  const setExpanded = (index, open) => {
    const key = keys[index];
    if (open) expanded.add(key);
    else expanded.delete(key);
    const card = blocksBox.children[index];
    const toggle = card.querySelector("[aria-expanded]:not([aria-haspopup])");
    card.querySelector(":scope > section").classList.toggle("hidden", !open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Collapse" : "Expand");
    toggle.querySelector("svg").classList.toggle("rotate-180", open);
  };

  const refreshSummary = (index) => {
    const target = blocksBox.children[index]?.querySelector("[data-summary]");
    if (target) target.textContent = summary(state.blocks[index]);
  };

  function renderBlocks() {
    blocksBox.replaceChildren(...state.blocks.map(blockCard));
    document.getElementById("block-count").textContent = `· ${state.blocks.length}`;
    showErrors();
  }

  for (const item of document.querySelectorAll("[data-add]")) {
    item.addEventListener("click", () => {
      const type = item.dataset.add;
      state.blocks.push({ type, ...structuredClone(BLOCK_DEFAULTS[type]) });
      const key = nextKey++;
      keys.push(key);
      expanded.add(key);
      renderBlocks();
      changed();
      blocksBox.lastElementChild?.querySelector("input, select")?.focus();
    });
  }

  // Variables (F11.4).
  let variablesSignature = "";
  let unused = [];

  function syncVariables() {
    const found = variableUsage(state);
    for (const name of found.undeclared) state.variables.push({ name, sample: "" });
    unused = found.unused;
    const signature = JSON.stringify(
      state.variables.map((variable) => [
        variable.name,
        usageLabel(found.usage.get(variable.name)),
      ]),
    );
    if (signature === variablesSignature) return;
    const namesChanged =
      JSON.stringify(state.variables.map((variable) => variable.name)) !==
      JSON.stringify(JSON.parse(variablesSignature || "[]").map(([name]) => name));
    variablesSignature = signature;
    renderVariables(found.usage);
    if (namesChanged) refreshWhenOptions();
  }

  function renderVariables(usage) {
    if (state.variables.length === 0) {
      variablesBox.replaceChildren(
        h("p", {
          class: "text-sm text-muted-foreground",
          text: "No variables. Type {{name}} in a field to add one.",
        }),
      );
      return;
    }
    variablesBox.replaceChildren(
      ...state.variables.map((variable, index) => {
        const use = usage.get(variable.name);
        const id = `v-${variable.name}`;
        const sample = h("input", {
          id,
          type: "text",
          class: "input h-11 min-w-0 flex-1 sm:h-9",
          "data-sample": variable.name,
          value: variable.sample,
          placeholder: "Sample value",
          oninput: () => {
            state.variables[index].sample = sample.value;
            changed();
          },
        });
        const removeButton = use
          ? null
          : h(
              "button",
              {
                type: "button",
                class: "btn size-11 sm:size-9",
                "data-variant": "ghost",
                "aria-label": `Remove ${variable.name}`,
                onclick: () => {
                  state.variables.splice(index, 1);
                  changed();
                },
              },
              icon("x"),
            );
        return h(
          "div",
          { class: "field gap-2", "data-variable": variable.name },
          h(
            "label",
            { for: id, class: "label flex flex-wrap items-center gap-1" },
            h("span", { class: "font-mono", text: variable.name }),
            use
              ? h("span", {
                  class: "font-normal text-muted-foreground",
                  text: `· ${usageLabel(use)}`,
                })
              : h("span", { class: "badge", "data-variant": "destructive", text: "unused" }),
          ),
          h("div", { class: "flex items-center gap-2" }, sample, removeButton),
          h("p", { class: "hidden text-sm text-destructive", "data-error-for": "sample" }),
        );
      }),
    );
  }

  function refreshWhenOptions() {
    for (const select of blocksBox.querySelectorAll("select[data-when]")) {
      const current = select.value;
      select.replaceChildren(
        h("option", { value: "", text: "always" }),
        ...state.variables.map((variable) =>
          h("option", { value: variable.name, text: variable.name }),
        ),
      );
      select.value = current;
    }
  }

  // Checks and errors (F11.2).
  const badge = (text, variant, iconName, extra = "") =>
    h("span", { class: `badge ${extra}`.trim(), "data-variant": variant }, icon(iconName), text);

  function showChecks() {
    if (!lastRender) return;
    const items = [];
    const { bytes, contrast } = lastRender;
    if (bytes > 0) {
      const size = `${(bytes / 1024).toFixed(1)} KB of 60 KB`;
      if (bytes > SIZE_WARNING) {
        items.push(
          badge(size, "outline", "alert", "border-amber-500 text-amber-700 dark:text-amber-400"),
        );
      } else items.push(badge(size, "outline", "check"));
    }
    for (const pair of contrast.slice(0, 3)) {
      const ok = pair.ratio >= MIN_CONTRAST;
      items.push(
        badge(
          `${pair.pair} ${pair.ratio.toFixed(1)}:1`,
          ok ? "outline" : "destructive",
          ok ? "check" : "alert",
        ),
      );
    }
    const count = renderErrors.length + saveErrors.length + unused.length;
    items.push(
      badge(
        `${count} ${count === 1 ? "error" : "errors"}`,
        count === 0 ? "outline" : "destructive",
        count === 0 ? "check" : "alert",
      ),
    );
    if (contrast.length > 0) {
      const list = h(
        "ul",
        { class: "grid gap-1 p-3 text-xs" },
        contrast.map((pair) =>
          h(
            "li",
            { class: "flex justify-between gap-4" },
            h("span", { text: pair.pair }),
            h("span", {
              class: pair.ratio >= MIN_CONTRAST ? "font-mono" : "font-mono text-destructive",
              text: `${pair.ratio.toFixed(2)}:1`,
            }),
          ),
        ),
      );
      items.push(
        h(
          "div",
          { class: "popover", "data-menu": "" },
          h("button", {
            type: "button",
            class: "btn h-11 sm:h-6",
            "data-variant": "ghost",
            "aria-expanded": "false",
            text: "All pairs",
          }),
          h("div", { "data-popover": "", "aria-hidden": "true", class: "w-64" }, list),
        ),
      );
    }
    checks.replaceChildren(...items);
  }

  function allErrors() {
    return [
      ...renderErrors,
      ...saveErrors,
      ...unused.map((name) => ({
        field: "variables",
        message: `The variable ${name} is declared but no field uses it.`,
      })),
    ];
  }

  const appendError = (line, message) => {
    line.textContent = line.textContent ? `${line.textContent} ${message}` : message;
    line.classList.remove("hidden");
  };

  /** Declared variables whose `{{name}}` the field holds: their samples may be the cause. */
  const samplesBehind = (error) => {
    const owner = error.blockIndex === undefined ? state : state.blocks[error.blockIndex];
    const declared = new Set(state.variables.map((variable) => variable.name));
    return [...new Set(namesIn(owner?.[error.field]))].filter((name) => declared.has(name));
  };

  function showErrors() {
    for (const card of blocksBox.querySelectorAll("[data-block]")) {
      card.classList.remove(...INVALID_CARD);
    }
    for (const line of document.querySelectorAll("#panel-edit [data-error-for]")) {
      line.classList.add("hidden");
      line.textContent = "";
    }
    for (const field of document.querySelectorAll("#panel-edit [aria-invalid]")) {
      field.removeAttribute("aria-invalid");
    }
    const errors = allErrors();
    for (const error of errors) {
      let scope = document.querySelector("#panel-edit section.card");
      let fallback = null;
      if (error.blockIndex !== undefined) {
        scope = blocksBox.children[error.blockIndex];
        if (!scope) continue;
        scope.classList.add(...INVALID_CARD);
        if (!expanded.has(keys[error.blockIndex])) setExpanded(error.blockIndex, true);
        fallback = scope.querySelector(':scope > [data-error-for="block"]');
      }
      const field = CSS.escape(String(error.field));
      const input = scope.querySelector(`[data-block-field="${field}"], [data-field="${field}"]`);
      input?.setAttribute("aria-invalid", "true");
      const names = samplesBehind(error);
      const line = scope.querySelector(`[data-error-for="${field}"]`) ?? fallback;
      if (line) {
        const from =
          names.length === 0
            ? ""
            : ` (from the sample of ${names.join(", ")}, saved with the template)`;
        appendError(line, `${error.message}${from}`);
      }
      const where =
        error.blockIndex === undefined
          ? error.field
          : `block ${error.blockIndex + 1} (${state.blocks[error.blockIndex]?.type ?? "?"}) ${error.field}`;
      for (const name of names) {
        const box = variablesBox.querySelector(`[data-variable="${CSS.escape(name)}"]`);
        if (!box) continue;
        box.querySelector("[data-sample]")?.setAttribute("aria-invalid", "true");
        const sampleLine = box.querySelector('[data-error-for="sample"]');
        if (sampleLine) appendError(sampleLine, `Refused in ${where}: ${error.message}`);
      }
    }
    errorList.replaceChildren(
      ...errors.map((error) => {
        const where =
          error.blockIndex === undefined
            ? error.field
            : `Block ${error.blockIndex + 1} (${state.blocks[error.blockIndex]?.type ?? "?"}) · ${error.field}`;
        return h("li", { text: `${where}: ${error.message}` });
      }),
    );
    if (lastRender) showChecks();
    updateSave();
  }

  function saveBlocked() {
    return saving || !dirty || renderErrors.length > 0 || unused.length > 0;
  }

  function updateSave() {
    const blocked = saveBlocked();
    for (const button of saveButtons) button.disabled = blocked;
  }

  // Save (F11.5 is the store's; here the hash, the 409 offer and the 422 errors).
  const showNotice = (title, message, action) => {
    if (!title) {
      notice.classList.add("hidden");
      notice.replaceChildren();
      return;
    }
    notice.className = "alert mb-4";
    notice.dataset.variant = "destructive";
    notice.replaceChildren(
      icon("alert"),
      h("h2", { text: title }),
      h("section", {}, h("p", { text: message }), action ?? null),
    );
  };

  const save = async () => {
    if (saveBlocked()) return;
    saving = true;
    updateSave();
    const body = hash === null ? { template: state } : { template: state, hash };
    const sent = revision;
    const result = await requestJson("PUT", path, body);
    saving = false;
    if (result.ok) {
      hash = result.data.hash;
      // An edit made while the save was on its way is not on disk yet.
      dirty = revision !== sent;
      showNotice(null);
      document.getElementById("unsaved-badge")?.remove();
      if (location.search) history.replaceState(null, "", location.pathname);
      refreshShipCount();
    } else if (result.status === 409) {
      showNotice(
        "This template changed on disk",
        "It was saved elsewhere since this page loaded. Reload to edit the version on disk; your changes here are lost.",
        h(
          "button",
          {
            type: "button",
            class: "btn mt-2",
            "data-variant": "outline",
            "data-action": "reload",
            onclick: () => {
              leaving = true;
              location.reload();
            },
          },
          "Reload",
        ),
      );
    } else if (result.status === 422 && Array.isArray(result.data?.error?.errors)) {
      saveErrors = result.data.error.errors.map((error) => {
        const match = /^blocks\.(\d+)\.(.+)$/.exec(error.field ?? "");
        return match
          ? { blockIndex: Number(match[1]), field: match[2], message: error.message }
          : { field: error.field ?? "template", message: error.message };
      });
      showErrors();
    } else {
      showNotice("Not saved", errorMessage(result));
    }
    updateSave();
  };
  for (const button of saveButtons) button.addEventListener("click", save);

  window.addEventListener("beforeunload", (event) => {
    if (dirty && !leaving) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  // Viewer options (F11.1).
  for (const button of document.querySelectorAll("[data-viewer-option]")) {
    button.addEventListener("click", () => {
      const option = button.dataset.viewerOption;
      view[option] = button.dataset.value;
      for (const sibling of button.parentElement.children) {
        sibling.setAttribute("aria-selected", String(sibling === button));
      }
      if (option === "scheme" && lastRender?.viewer) frame.srcdoc = lastRender.viewer[view.scheme];
      if (option === "width") {
        frame.classList.toggle("w-[600px]", view.width === "600");
        frame.classList.toggle("w-[390px]", view.width === "390");
      }
      if (option === "part") {
        frame.classList.toggle("hidden", view.part !== "html");
        textView.classList.toggle("hidden", view.part !== "text");
      }
    });
  }

  // Phone tabs (F11.8).
  for (const tab of document.querySelectorAll("#phone-tabs [data-panel]")) {
    tab.addEventListener("click", () => {
      for (const other of document.querySelectorAll("#phone-tabs [data-panel]")) {
        const selected = other === tab;
        other.setAttribute("aria-selected", String(selected));
        document
          .getElementById(`panel-${other.dataset.panel}`)
          .classList.toggle("max-sm:hidden", !selected);
      }
    });
  }

  // Rename and delete.
  const renameDialog = document.getElementById("rename-dialog");
  const renameInput = document.getElementById("rename-name");
  const deleteDialog = document.getElementById("delete-dialog");
  const deleteInput = document.getElementById("delete-confirm");
  const deleteButton = document.querySelector('[data-action="delete-apply"]');
  const deleteError = document.getElementById("delete-error");

  for (const item of document.querySelectorAll('[data-action="rename"]')) {
    item.addEventListener("click", () => {
      renameInput.value = state.name;
      renameDialog.showModal();
    });
  }
  document.querySelector('[data-action="rename-apply"]').addEventListener("click", () => {
    const name = renameInput.value.trim();
    if (name.length < 1 || name.length > 80) return;
    state.name = name;
    document.getElementById("template-name").textContent = name;
    document.title = `${name} · mail-kit studio`;
    renameDialog.close();
    changed();
  });

  for (const item of document.querySelectorAll('[data-action="delete"]')) {
    item.addEventListener("click", () => {
      deleteInput.value = "";
      deleteButton.disabled = true;
      deleteError.classList.add("hidden");
      deleteDialog.showModal();
    });
  }
  deleteInput.addEventListener("input", () => {
    deleteButton.disabled = deleteInput.value !== state.id;
  });
  deleteButton.addEventListener("click", async () => {
    if (deleteInput.value !== state.id) return;
    if (hash === null) {
      leaving = true;
      location.href = "/";
      return;
    }
    deleteButton.disabled = true;
    const result = await requestJson("DELETE", path, { hash, confirm: state.id });
    if (result.ok) {
      leaving = true;
      location.href = "/";
      return;
    }
    deleteError.textContent = errorMessage(result);
    deleteError.classList.remove("hidden");
    deleteButton.disabled = false;
  });

  // Ship (F12; the server side is T24's).
  const shipSheet = document.getElementById("ship-sheet");
  const shipBody = document.getElementById("ship-body");
  const shipButton = document.querySelector('[data-action="ship-apply"]');
  let shipFiles = [];

  async function refreshShipCount() {
    const result = await requestJson("GET", "/api/ship");
    const count = result.ok && Array.isArray(result.data?.files) ? result.data.files.length : null;
    for (const target of document.querySelectorAll("[data-ship-count]")) {
      target.textContent = count === null ? "?" : `${count} ${count === 1 ? "file" : "files"}`;
    }
  }

  for (const item of document.querySelectorAll('[data-action="ship"]')) {
    item.addEventListener("click", async () => {
      shipButton.disabled = true;
      shipButton.classList.remove("hidden");
      shipBody.replaceChildren(
        h("p", { class: "text-sm text-muted-foreground", text: "Reading the changed files…" }),
      );
      shipSheet.showModal();
      const result = await requestJson("GET", "/api/ship");
      if (!result.ok) {
        shipBody.replaceChildren(
          h("p", { class: "text-sm text-destructive", text: errorMessage(result) }),
        );
        return;
      }
      shipFiles = result.data.files;
      const parts = [];
      if (dirty) {
        parts.push(
          h("p", {
            class: "text-sm text-amber-700 dark:text-amber-400",
            text: "This page has unsaved changes; only saved files are shipped.",
          }),
        );
      }
      if (shipFiles.length === 0) {
        parts.push(
          h("p", {
            class: "text-sm text-muted-foreground",
            text: "Nothing to ship: no saved template change.",
          }),
        );
      } else {
        parts.push(
          h(
            "ul",
            {
              class: "grid gap-1 rounded-md border p-3 font-mono text-xs break-all",
              "data-ship-files": "",
            },
            shipFiles.map((file) => h("li", { text: file })),
          ),
        );
      }
      shipBody.replaceChildren(...parts);
      shipButton.disabled = shipFiles.length === 0;
    });
  }

  shipButton.addEventListener("click", async () => {
    shipButton.disabled = true;
    shipButton.textContent = "Opening…";
    const result = await requestJson("POST", "/api/ship", { files: shipFiles });
    shipButton.textContent = "Open pull request";
    if (result.ok) {
      shipButton.classList.add("hidden");
      shipBody.replaceChildren(
        h("p", { class: "text-sm font-medium", text: "Draft pull request opened" }),
        h("a", {
          href: result.data.url,
          target: "_blank",
          rel: "noopener noreferrer",
          class: "text-sm break-all text-primary underline",
          "data-ship-url": "",
          text: result.data.url,
        }),
        h("p", {
          class: "text-sm text-muted-foreground",
          "data-ship-notice": "",
          text: result.data.notice,
        }),
      );
      refreshShipCount();
      return;
    }
    const error = result.data?.error ?? {};
    shipBody.replaceChildren(
      h("p", {
        class: "text-sm font-medium text-destructive",
        "data-ship-step": "",
        text: error.step ? `Failed at the step "${error.step}".` : errorMessage(result),
      }),
      error.output
        ? h("pre", {
            class:
              "max-h-64 overflow-auto rounded-md border bg-muted p-3 font-mono text-xs whitespace-pre-wrap",
            text: error.output,
          })
        : null,
      error.branch
        ? h("p", {
            class: "text-sm",
            text: `The commit is kept on the branch ${error.branch}; push it again or ship once more.`,
          })
        : null,
    );
    shipButton.disabled = false;
  });

  syncVariables();
  renderBlocks();
  updateSave();
  render();
  refreshShipCount();
}

// The creator (F11.6).

function startCreator(data) {
  const form = document.getElementById("creator");
  const project = document.getElementById("project");
  const newProject = document.getElementById("new-project");
  project.addEventListener("change", () => {
    newProject.classList.toggle("hidden", project.value !== "");
    if (project.value === "") newProject.focus();
  });
  const fail = (field, message) => {
    const line = form.querySelector(`[data-error-for="${field}"]`);
    line.textContent = message;
    line.classList.remove("hidden");
    form
      .querySelector(`#${field === "project" && project.value === "" ? "new-project" : field}`)
      ?.setAttribute("aria-invalid", "true");
  };
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    for (const line of form.querySelectorAll("[data-error-for]")) line.classList.add("hidden");
    for (const field of form.querySelectorAll("[aria-invalid]"))
      field.removeAttribute("aria-invalid");
    const values = Object.fromEntries(new FormData(form));
    const projectId = values.project || String(values.newProject ?? "").trim();
    const id = String(values.id ?? "").trim();
    const name = String(values.name ?? "").trim();
    let ok = true;
    if (projectId.length < 2 || projectId.length > 40 || !ID_PATTERN.test(projectId)) {
      fail("project", "A project id is 2 to 40 characters of a-z, 0-9 and dashes.");
      ok = false;
    }
    if (id.length < 2 || id.length > 60 || !ID_PATTERN.test(id)) {
      fail("id", "An id is 2 to 60 characters of a-z, 0-9 and dashes.");
      ok = false;
    } else if (
      data.templates.some((template) => template.project === projectId && template.id === id)
    ) {
      fail("id", `${id} is already used in ${projectId}.`);
      ok = false;
    }
    if (name.length < 1 || name.length > 80) {
      fail("name", "A name is 1 to 80 characters.");
      ok = false;
    }
    if (!ok) return;
    const query = new URLSearchParams({
      start: values.start ?? "blank",
      name,
      theme: values.theme,
      lang: values.lang,
    });
    if (values.start === "sample") query.set("sample", values.sample);
    if (values.start === "copy") query.set("copy", values.copy);
    location.href = `/t/${encodeURIComponent(projectId)}/${encodeURIComponent(id)}?${query}`;
  });
}

if (typeof document !== "undefined") {
  const source = document.getElementById("studio-data");
  if (source) {
    const data = JSON.parse(source.textContent);
    setupMenus();
    setupDialogs();
    if (data.page === "editor") startEditor(data);
    if (data.page === "creator") startCreator(data);
  }
}
