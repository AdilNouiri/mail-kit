import { builtInThemes } from "../src/themes/index.ts";
import type { Template } from "../src/types.ts";

/** One refusal of a template file (F9.8): the file and the field it names. */
export interface TemplateCheckError {
  /** The file as given to `checkTemplate`, such as `templates/majordome/magic-link.json`. */
  readonly path: string;
  /** Dotted field path inside the file (`blocks.2.url`, `variables.0.name`), or `id`. */
  readonly field: string;
  readonly message: string;
}

export interface TemplateCheckResult {
  /** Set only when `errors` is empty. */
  readonly template?: Template;
  readonly errors: readonly TemplateCheckError[];
}

const reservedWords = new Set([
  "arguments",
  "undefined",
  "NaN",
  "Infinity",
  "globalThis",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "debugger",
  "default",
  "delete",
  "do",
  "else",
  "enum",
  "eval",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "implements",
  "import",
  "in",
  "instanceof",
  "interface",
  "let",
  "new",
  "null",
  "package",
  "private",
  "protected",
  "public",
  "return",
  "static",
  "super",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "var",
  "void",
  "while",
  "with",
  "yield",
]);

const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const VARIABLE = /^[a-zA-Z][a-zA-Z0-9]{0,39}$/;
const PLACEHOLDER = /\{\{([a-zA-Z][a-zA-Z0-9]{0,39})\}\}/g;
const TOP_LEVEL = [
  "id",
  "project",
  "name",
  "description",
  "theme",
  "lang",
  "variables",
  "subject",
  "preheader",
  "footerReason",
  "blocks",
] as const;
const BLOCK_FIELDS: Record<string, readonly string[]> = {
  heading: ["text"],
  paragraph: ["content"],
  button: ["label", "url", "fallback"],
  link: ["lead", "url"],
  code: ["code", "group"],
  note: ["content"],
  divider: [],
};

/**
 * The module constant of a template id: its camel case (`magic-link` → `magicLink`).
 * T20 maps the names a consumer imports back to ids with it.
 */
export function constantName(id: string): string {
  return id
    .split("-")
    .map((part, index) => (index === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join("");
}

/** True for a constant a module cannot declare: `templates` or a JavaScript reserved word. */
export function isReservedConstant(name: string): boolean {
  return name === "templates" || reservedWords.has(name);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Checks a parsed template file against section 4.5 and F9.8: known fields only, every
 * placeholder declared, every variable used (`when` counts), `id` equal to the file name
 * and `project` to the folder name of `path`, a built-in theme, a constant name that is
 * not reserved. The uniqueness of constant names inside a project is checked by
 * `buildTemplates`, which sees every file. Pure: reads no file.
 */
export function checkTemplate(json: unknown, path: string): TemplateCheckResult {
  const errors: { path: string; field: string; message: string }[] = [];
  const fail = (field: string, message: string) => errors.push({ path, field, message });
  if (!isRecord(json)) {
    fail("", "The file must hold a JSON object.");
    return { errors };
  }

  const segments = path.split(/[\\/]/);
  const fileName = (segments.at(-1) ?? "").replace(/\.json$/, "");
  const folderName = segments.at(-2) ?? "";

  for (const key of Object.keys(json)) {
    if (!(TOP_LEVEL as readonly string[]).includes(key)) fail(key, `Unknown field "${key}".`);
  }

  const used = new Set<string>();
  const declared = new Set<string>();
  const scan = (field: string, text: string) => {
    for (const match of text.matchAll(PLACEHOLDER)) {
      const name = match[1] as string;
      used.add(name);
      if (!declared.has(name)) fail(field, `The placeholder {{${name}}} has no declared variable.`);
    }
    if (text.replace(PLACEHOLDER, "").includes("{{")) {
      fail(field, "A {{ is not a valid placeholder: use {{name}} with a letter first, 40 at most.");
    }
  };
  const hasPlaceholder = (text: string) => text.includes("{{");

  const textField = (
    field: string,
    value: unknown,
    min: number,
    max: number,
    options: { required: boolean; singleLine?: boolean } = { required: true },
  ): value is string => {
    if (value === undefined && !options.required) return false;
    if (typeof value !== "string") {
      fail(field, "Must be a string.");
      return false;
    }
    if (!hasPlaceholder(value) && (value.length < min || value.length > max)) {
      fail(field, `Must be ${min} to ${max} characters.`);
    }
    if (options.singleLine && /[\r\n]/.test(value)) fail(field, "Must not hold a line break.");
    return true;
  };

  const id = json.id;
  if (typeof id !== "string" || !ID.test(id) || id.length < 2 || id.length > 60) {
    fail("id", "Must match ^[a-z][a-z0-9]*(-[a-z0-9]+)*$ and be 2 to 60 characters.");
  } else {
    if (id !== fileName) fail("id", `Must equal the file name "${fileName}".`);
    const constant = constantName(id);
    if (isReservedConstant(constant)) {
      fail("id", `The constant "${constant}" is reserved: choose another id.`);
    }
  }
  const project = json.project;
  if (
    typeof project !== "string" ||
    !ID.test(project) ||
    project.length < 2 ||
    project.length > 40
  ) {
    fail("project", "Must match ^[a-z][a-z0-9]*(-[a-z0-9]+)*$ and be 2 to 40 characters.");
  } else if (project !== folderName) {
    fail("project", `Must equal the folder name "${folderName}".`);
  }

  if (typeof json.name !== "string" || json.name.length < 1 || json.name.length > 80) {
    fail("name", "Must be a string of 1 to 80 characters.");
  }
  if (
    json.description !== undefined &&
    (typeof json.description !== "string" || json.description.length > 300)
  ) {
    fail("description", "Must be a string of at most 300 characters.");
  }
  if (
    typeof json.theme !== "string" ||
    !Object.hasOwn(builtInThemes, json.theme) ||
    builtInThemes[json.theme as keyof typeof builtInThemes] === undefined
  ) {
    fail("theme", `Must be a built-in theme: ${Object.keys(builtInThemes).join(", ")}.`);
  }
  if (json.lang !== "fr" && json.lang !== "en") fail("lang", 'Must be "fr" or "en".');

  const variables = json.variables;
  if (!Array.isArray(variables) || variables.length > 30) {
    fail("variables", "Must be a list of at most 30 variables.");
  } else {
    variables.forEach((variable: unknown, index) => {
      const at = `variables.${index}`;
      if (!isRecord(variable)) {
        fail(at, "Must be an object { name, description?, sample }.");
        return;
      }
      for (const key of Object.keys(variable)) {
        if (!["name", "description", "sample"].includes(key)) {
          fail(`${at}.${key}`, `Unknown field "${key}".`);
        }
      }
      if (typeof variable.name !== "string" || !VARIABLE.test(variable.name)) {
        fail(`${at}.name`, "Must match ^[a-zA-Z][a-zA-Z0-9]{0,39}$.");
      } else if (declared.has(variable.name)) {
        fail(`${at}.name`, `The variable "${variable.name}" is declared twice.`);
      } else declared.add(variable.name);
      if (variable.description !== undefined && typeof variable.description !== "string") {
        fail(`${at}.description`, "Must be a string.");
      }
      if (typeof variable.sample !== "string" || variable.sample.length > 2000) {
        fail(`${at}.sample`, "Must be a string of at most 2,000 characters.");
      } else {
        for (const address of variable.sample.matchAll(/[\w.+-]+@([\w-]+(?:\.[\w-]+)+)/g)) {
          const domain = (address[1] as string).toLowerCase();
          if (domain !== "example.com" && !domain.endsWith(".example.com")) {
            fail(`${at}.sample`, `The address ${address[0]} must be on example.com.`);
          }
        }
      }
    });
  }

  if (textField("subject", json.subject, 1, 200, { required: true, singleLine: true })) {
    scan("subject", json.subject as string);
  }
  if (textField("preheader", json.preheader, 0, 140, { required: false, singleLine: true })) {
    scan("preheader", json.preheader as string);
  }
  if (textField("footerReason", json.footerReason, 1, 300, { required: false })) {
    scan("footerReason", json.footerReason as string);
  }

  const blocks = json.blocks;
  if (!Array.isArray(blocks) || blocks.length < 1 || blocks.length > 30) {
    fail("blocks", "Must be a list of 1 to 30 blocks.");
  } else {
    blocks.forEach((block: unknown, index) => {
      const at = `blocks.${index}`;
      if (!isRecord(block)) {
        fail(at, "Must be an object.");
        return;
      }
      const type = block.type;
      if (typeof type !== "string" || !Object.hasOwn(BLOCK_FIELDS, type)) {
        fail(`${at}.type`, `Must be one of ${Object.keys(BLOCK_FIELDS).join(", ")}.`);
        return;
      }
      const allowed = ["type", "when", ...(BLOCK_FIELDS[type] ?? [])];
      for (const key of Object.keys(block)) {
        if (!allowed.includes(key)) fail(`${at}.${key}`, `Unknown field "${key}" for a ${type}.`);
      }
      if (block.when !== undefined) {
        if (typeof block.when !== "string" || !declared.has(block.when)) {
          fail(`${at}.when`, "Must name a declared variable.");
        } else used.add(block.when);
      }
      const text = (key: string, min: number, max: number) => {
        if (textField(`${at}.${key}`, block[key], min, max)) scan(`${at}.${key}`, block[key]);
      };
      const rich = (key: string) => {
        const value = block[key];
        if (typeof value === "string") {
          scan(`${at}.${key}`, value);
          return;
        }
        if (!Array.isArray(value) || value.length === 0) {
          fail(`${at}.${key}`, "Must be a string or a list of runs.");
          return;
        }
        value.forEach((run: unknown, runIndex) => {
          const runAt = `${at}.${key}.${runIndex}`;
          if (typeof run === "string") scan(runAt, run);
          else if (isRecord(run) && typeof run.bold === "string" && Object.keys(run).length === 1) {
            scan(`${runAt}.bold`, run.bold);
          } else if (
            isRecord(run) &&
            typeof run.text === "string" &&
            typeof run.url === "string" &&
            Object.keys(run).length === 2
          ) {
            scan(`${runAt}.text`, run.text);
            scan(`${runAt}.url`, run.url);
          } else fail(runAt, "Must be a string, { bold } or { text, url }.");
        });
      };
      if (type === "heading") text("text", 1, 120);
      if (type === "paragraph" || type === "note") rich("content");
      if (type === "button") {
        text("label", 1, 40);
        text("url", 1, 2000);
        if (block.fallback !== undefined && typeof block.fallback !== "boolean") {
          fail(`${at}.fallback`, "Must be true or false.");
        }
      }
      if (type === "link") {
        text("lead", 0, 300);
        text("url", 1, 2000);
      }
      if (type === "code") {
        if (typeof block.code !== "string") fail(`${at}.code`, "Must be a string.");
        else {
          scan(`${at}.code`, block.code);
          if (!hasPlaceholder(block.code) && !/^[A-Z0-9]{1,12}$/.test(block.code)) {
            fail(`${at}.code`, "Must be 1 to 12 characters of A-Z and 0-9.");
          }
        }
        if (
          block.group !== undefined &&
          (!Number.isInteger(block.group) ||
            (block.group as number) < 0 ||
            (block.group as number) > 6)
        ) {
          fail(`${at}.group`, "Must be a whole number from 0 to 6.");
        }
      }
    });
  }

  if (Array.isArray(variables)) {
    variables.forEach((variable: unknown, index) => {
      const name = isRecord(variable) ? variable.name : undefined;
      if (typeof name === "string" && declared.has(name) && !used.has(name)) {
        fail(`variables.${index}.name`, `The variable "${name}" is never used.`);
      }
    });
  }

  if (errors.length > 0) return { errors };
  const template: Template = {
    id: json.id as string,
    project: json.project as string,
    name: json.name as string,
    ...(json.description === undefined ? {} : { description: json.description as string }),
    theme: json.theme as Template["theme"],
    lang: json.lang as Template["lang"],
    variables: json.variables as Template["variables"],
    subject: json.subject as string,
    ...(json.preheader === undefined ? {} : { preheader: json.preheader as string }),
    ...(json.footerReason === undefined ? {} : { footerReason: json.footerReason as string }),
    blocks: json.blocks as Template["blocks"],
  };
  return { template, errors };
}
