import { execFile } from "node:child_process";
import type { Dirent } from "node:fs";
import { lstat, readdir, readFile, realpath, stat } from "node:fs/promises";
import { basename, dirname, join, posix, sep } from "node:path";
import { promisify } from "node:util";
import type {
  CodeMail,
  Consumer,
  OtherSender,
  RootStatus,
  ScanContext,
  ScanResult,
  ScanWarning,
  SenderDependency,
  TemplateImport,
} from "./types.ts";

const run = promisify(execFile);

const MAX_DEPTH = 3;
const MAX_FILES = 5000;
const MAX_FILE_BYTES = 1_000_000;
const MAX_CALL_CHARS = 4000;
const SOURCE_EXTENSIONS = [".ts", ".tsx", ".js", ".mjs"];
const DEPENDENCY_FIELDS = [
  "dependencies",
  "devDependencies",
  "peerDependencies",
  "optionalDependencies",
] as const;
const SENDERS: readonly SenderDependency[] = ["resend", "nodemailer"];

function skipped(name: string): boolean {
  return (
    name === "node_modules" || name === "dist" || name.endsWith(".noindex") || name.endsWith("-wt")
  );
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

interface Found {
  repositories: string[];
  warnings: ScanWarning[];
}

async function findRepositories(dir: string, depth: number, found: Found): Promise<void> {
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    found.warnings.push({
      name: basename(dir),
      path: dir,
      message: `Cannot read the folder: ${message(error)}`,
    });
    return;
  }
  if (entries.some((entry) => entry.name === ".git")) {
    found.repositories.push(dir);
    return;
  }
  if (depth >= MAX_DEPTH) return;
  const folders = entries
    .filter((entry) => entry.isDirectory() && !entry.isSymbolicLink() && !skipped(entry.name))
    .map((entry) => entry.name)
    .sort();
  for (const name of folders) await findRepositories(join(dir, name), depth + 1, found);
}

async function trackedFiles(path: string, ctx: ScanContext): Promise<string[]> {
  const { stdout } = await run(ctx.git, ["ls-files", "-z"], {
    cwd: path,
    env: ctx.env as NodeJS.ProcessEnv,
    maxBuffer: 256 * 1024 * 1024,
  });
  return stdout.split("\0").filter((file) => file !== "");
}

async function readRegularFile(path: string, repositoryReal: string): Promise<string | null> {
  try {
    const info = await lstat(path);
    if (!info.isFile() || info.size > MAX_FILE_BYTES) return null;
    const parent = await realpath(dirname(path));
    if (parent !== repositoryReal && !parent.startsWith(repositoryReal + sep)) return null;
    return await readFile(path, "utf8");
  } catch {
    return null;
  }
}

interface PackageInfo {
  file: string;
  dependencies: Record<string, string>;
}

async function readPackages(
  repository: string,
  repositoryReal: string,
  files: readonly string[],
): Promise<PackageInfo[]> {
  const found: PackageInfo[] = [];
  const names = files
    .filter((file) => posix.basename(file) === "package.json")
    .sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b));
  for (const file of names) {
    const text = await readRegularFile(join(repository, file), repositoryReal);
    if (text === null) continue;
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      continue;
    }
    if (typeof json !== "object" || json === null) continue;
    const dependencies: Record<string, string> = {};
    for (const field of DEPENDENCY_FIELDS) {
      const block = (json as Record<string, unknown>)[field];
      if (typeof block !== "object" || block === null) continue;
      for (const [name, version] of Object.entries(block)) {
        if (typeof version === "string" && !(name in dependencies)) dependencies[name] = version;
      }
    }
    found.push({ file, dependencies });
  }
  return found;
}

function tagOf(version: string): string | null {
  const hash = version.lastIndexOf("#");
  if (hash === -1) return null;
  const tag = version.slice(hash + 1);
  return tag === "" ? null : tag;
}

/** The source with every comment replaced by spaces (newlines kept), so offsets and lines hold. */
function stripComments(text: string): string {
  let out = "";
  let quote: string | null = null;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i] as string;
    if (quote !== null) {
      out += char;
      if (char === "\\" && i + 1 < text.length) {
        i += 1;
        out += text[i] as string;
      } else if (char === quote) quote = null;
      continue;
    }
    const next = text[i + 1];
    if (char === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") {
        out += " ";
        i += 1;
      }
      i -= 1;
    } else if (char === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      const stop = end === -1 ? text.length : end + 2;
      for (; i < stop; i += 1) out += text[i] === "\n" ? "\n" : " ";
      i -= 1;
    } else {
      if (char === '"' || char === "'" || char === "`") quote = char;
      out += char;
    }
  }
  return out;
}

function lineAt(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i += 1) if (text.charCodeAt(i) === 10) line += 1;
  return line;
}

/** The text between the parenthesis at `open` and its match, skipping strings; null if unbalanced. */
function callArguments(text: string, open: number): string | null {
  let depth = 0;
  let quote: string | null = null;
  const end = Math.min(text.length, open + MAX_CALL_CHARS);
  for (let i = open; i < end; i += 1) {
    const char = text[i] as string;
    if (quote !== null) {
      if (char === "\\") i += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") quote = char;
    else if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth === 0) return text.slice(open + 1, i);
    }
  }
  return null;
}

function topLevelArguments(args: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let i = 0; i < args.length; i += 1) {
    const char = args[i] as string;
    if (quote !== null) {
      if (char === "\\") i += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === "`") quote = char;
    else if (char === "(" || char === "[" || char === "{") depth += 1;
    else if (char === ")" || char === "]" || char === "}") depth -= 1;
    else if (char === "," && depth === 0) {
      parts.push(args.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(args.slice(start));
  return parts;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const IMPORT_PATTERN =
  /import\s+(?:type\s+)?(?:\{([^}]*)\}|\*\s+as\s+([A-Za-z_$][\w$]*))\s*from\s*["']mail-kit\/templates\/([A-Za-z0-9-]+)(?:\.js)?["']/g;

function renderTemplateSecondArguments(text: string): string[] {
  const seconds: string[] = [];
  for (const match of text.matchAll(/\brenderTemplate\s*\(/g)) {
    const open = match.index + match[0].length - 1;
    const args = callArguments(text, open);
    if (args === null) continue;
    const second = topLevelArguments(args)[1];
    if (second !== undefined) seconds.push(second);
  }
  return seconds;
}

function findImports(text: string, file: string): TemplateImport[] {
  const imports: TemplateImport[] = [];
  const seconds = renderTemplateSecondArguments(text);
  if (seconds.length === 0) return imports;
  for (const match of text.matchAll(IMPORT_PATTERN)) {
    const [, braces, namespace, project] = match;
    if (project === undefined) continue;
    const names: string[] = [];
    if (braces !== undefined) {
      for (const part of braces.split(",")) {
        const [name, alias] = part
          .trim()
          .replace(/^type\s+/, "")
          .split(/\s+as\s+/);
        if (name === undefined || name === "") continue;
        const local = alias ?? name;
        const word = new RegExp(`(?<![\\w$.])${escapeRegExp(local)}(?![\\w$])`);
        if (seconds.some((second) => word.test(second)) && !names.includes(name)) names.push(name);
      }
    } else if (namespace !== undefined) {
      const member = new RegExp(
        `(?<![\\w$.])${escapeRegExp(namespace)}\\.([A-Za-z_$][\\w$]*)`,
        "g",
      );
      for (const second of seconds) {
        for (const used of second.matchAll(member)) {
          const name = used[1];
          if (name !== undefined && !names.includes(name)) names.push(name);
        }
      }
    }
    if (names.length === 0) continue;
    imports.push({ project, names, file, line: lineAt(text, match.index) });
  }
  return imports;
}

const STRING_LITERAL =
  /^\s*(?:"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\$]|\\.)*)`)\s*$/;

function literalValue(source: string): string | null {
  const match = STRING_LITERAL.exec(source);
  if (match === null) return null;
  const raw = match[1] ?? match[2] ?? match[3] ?? "";
  return raw.replace(/\\(.)/g, "$1");
}

function constantValue(text: string, name: string): string | null {
  const pattern = new RegExp(
    `\\bconst\\s+${escapeRegExp(name)}\\s*(?::[^=\\n]+)?=\\s*("(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*'|\`(?:[^\`\\\\$]|\\\\.)*\`)\\s*(?:as\\s+const\\s*)?[;\\n]`,
  );
  const match = pattern.exec(text);
  return match?.[1] === undefined ? null : literalValue(match[1]);
}

function subjectOf(text: string, args: string): string | null {
  for (const part of topLevelArguments(args)) {
    const inner = part.trim().replace(/^\{/, "").replace(/\}$/, "");
    for (const property of topLevelArguments(inner)) {
      if (/^\s*subject\s*$/.test(property)) return constantValue(text, "subject");
      const match = /^\s*subject\s*:\s*([\s\S]*)$/.exec(property);
      if (match?.[1] === undefined) continue;
      const literal = literalValue(match[1]);
      if (literal !== null) return literal;
      const identifier = /^\s*([A-Za-z_$][\w$]*)\s*$/.exec(match[1]);
      return identifier?.[1] === undefined ? null : constantValue(text, identifier[1]);
    }
  }
  return null;
}

function findCodeMails(text: string, file: string, repository: string): CodeMail[] {
  const mails: CodeMail[] = [];
  for (const match of text.matchAll(/(?<![\w$])renderMail\s*\(/g)) {
    const before = text.slice(Math.max(0, match.index - 12), match.index);
    if (/function\s*$/.test(before)) continue;
    const args = callArguments(text, match.index + match[0].length - 1);
    mails.push({
      repository,
      file,
      line: lineAt(text, match.index),
      subject: args === null ? null : subjectOf(text, args),
    });
  }
  return mails;
}

async function mapLimit<T>(
  items: readonly T[],
  limit: number,
  work: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++] as T;
      await work(item);
    }
  });
  await Promise.all(workers);
}

interface RepositoryScan {
  consumer?: Consumer;
  codeMails: CodeMail[];
  sender?: OtherSender;
  warnings: ScanWarning[];
}

async function scanRepository(repository: string, ctx: ScanContext): Promise<RepositoryScan> {
  const name = basename(repository);
  const result: RepositoryScan = { codeMails: [], warnings: [] };
  let files: string[];
  try {
    files = await trackedFiles(repository, ctx);
  } catch (error) {
    result.warnings.push({
      name,
      path: repository,
      message: `Cannot read the repository: ${message(error)}`,
    });
    return result;
  }
  let repositoryReal: string;
  try {
    repositoryReal = await realpath(repository);
  } catch (error) {
    result.warnings.push({
      name,
      path: repository,
      message: `Cannot read the repository: ${message(error)}`,
    });
    return result;
  }
  const packages = await readPackages(repository, repositoryReal, files);
  const kit = packages.find((info) => "mail-kit" in info.dependencies);
  if (kit === undefined) {
    const dependencies = SENDERS.filter((sender) =>
      packages.some((info) => sender in info.dependencies),
    );
    if (dependencies.length > 0) result.sender = { name, path: repository, dependencies };
    return result;
  }
  const version = kit.dependencies["mail-kit"] as string;

  let sources = files
    .filter((file) => SOURCE_EXTENSIONS.some((extension) => file.endsWith(extension)))
    .sort();
  if (sources.length > MAX_FILES) {
    result.warnings.push({
      name,
      path: repository,
      message: `Scan stopped at ${MAX_FILES} files of ${sources.length}.`,
    });
    sources = sources.slice(0, MAX_FILES);
  }
  const imports: TemplateImport[] = [];
  const perFile = new Map<string, { imports: TemplateImport[]; mails: CodeMail[] }>();
  await mapLimit(sources, 32, async (file) => {
    const raw = await readRegularFile(join(repository, file), repositoryReal);
    if (raw === null) return;
    const text = stripComments(raw);
    const hasImports = text.includes("mail-kit/templates/");
    const hasMail = text.includes("renderMail");
    if (!hasImports && !hasMail) return;
    perFile.set(file, {
      imports: hasImports ? findImports(text, file) : [],
      mails: hasMail ? findCodeMails(text, file, name) : [],
    });
  });
  for (const file of sources) {
    const found = perFile.get(file);
    if (found === undefined) continue;
    imports.push(...found.imports);
    result.codeMails.push(...found.mails);
  }
  result.consumer = {
    name,
    path: repository,
    packageJson: kit.file,
    version,
    tag: tagOf(version),
    imports,
  };
  return result;
}

/**
 * The usage scan (F10.4 to F10.6): git repositories under each root (depth at most 3, no
 * symbolic link, skipping `node_modules`, `dist`, `*.noindex` and `*-wt`), their
 * `package.json` files, and in a consumer its tracked sources (at most 5,000 files). Git
 * runs through `execFile(ctx.git, [...], { env: ctx.env })`. A missing root or an
 * unreadable repository is reported in the result, never thrown.
 */
export async function scan(roots: readonly string[], ctx: ScanContext): Promise<ScanResult> {
  const statuses: RootStatus[] = [];
  const found: Found = { repositories: [], warnings: [] };
  for (const root of roots) {
    let isFolder = false;
    try {
      isFolder = (await stat(root)).isDirectory();
    } catch {
      isFolder = false;
    }
    statuses.push({ path: root, found: isFolder });
    if (isFolder) await findRepositories(root, 0, found);
  }
  const repositories = [...new Set(found.repositories)];
  const consumers: Consumer[] = [];
  const codeMails: CodeMail[] = [];
  const otherSenders: OtherSender[] = [];
  const warnings = [...found.warnings];
  const scans = new Map<string, RepositoryScan>();
  await mapLimit(repositories, 4, async (repository) => {
    scans.set(repository, await scanRepository(repository, ctx));
  });
  for (const repository of repositories) {
    const one = scans.get(repository);
    if (one === undefined) continue;
    if (one.consumer !== undefined) consumers.push(one.consumer);
    if (one.sender !== undefined) otherSenders.push(one.sender);
    codeMails.push(...one.codeMails);
    warnings.push(...one.warnings);
  }
  return {
    scannedAt: ctx.now().toISOString(),
    roots: statuses,
    consumers,
    codeMails,
    otherSenders,
    warnings,
  };
}
