import type { IncomingHttpHeaders } from "node:http";
import type { BuiltInThemeId, Lang, Template } from "../src/types.ts";

// Frozen in T17 (spec/decisions/T17.md). A change beyond an addition is a spec change.

export type HttpMethod = "GET" | "POST" | "PUT" | "DELETE";

/** What a route handler receives; the guard has already passed (studio/guard.ts). */
export interface StudioRequest {
  readonly method: HttpMethod;
  /** Parsed against the studio's origin; `url.pathname` is still percent-encoded. */
  readonly url: URL;
  /** The `:name` segments of the route's path, percent-decoded once. */
  readonly params: Readonly<Record<string, string>>;
  readonly headers: IncomingHttpHeaders;
  /** Reads and parses the JSON body once, within the guard's size limit (413, 400). */
  readonly json: () => Promise<unknown>;
}

export interface StudioResponse {
  readonly status: number;
  /** Merged over the server's defaults; a route may replace `Content-Security-Policy`. */
  readonly headers?: Readonly<Record<string, string>>;
  readonly body?: string;
}

export interface Route {
  readonly method: HttpMethod;
  /**
   * Literal segments and `:name` parameters, one path segment each, matched exactly:
   * `/api/templates/:project/:id`. Routes are tried in the registry's order.
   */
  readonly path: string;
  readonly handle: (
    request: StudioRequest,
    ctx: StudioContext,
  ) => StudioResponse | Promise<StudioResponse>;
}

/** The answer's `error` object of 06-api 6.3; `details` are spread beside `code`. */
export interface ErrorBody {
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly field?: string;
    readonly [detail: string]: unknown;
  };
}

/**
 * Thrown by a route, the guard, the store or ship; the server answers
 * `{ error: { code, message, field?, ...details } }` with `status`. Any other error is a
 * 500 `internal` whose message is not sent.
 */
export class StudioError extends Error {
  override readonly name = "StudioError";
  readonly status: number;
  readonly code: string;
  // `declare`: an es2022 class field would always create the property, set to undefined.
  declare readonly field?: string;
  declare readonly details?: Readonly<Record<string, unknown>>;

  constructor(
    status: number,
    code: string,
    message: string,
    options?: { readonly field?: string; readonly details?: Readonly<Record<string, unknown>> },
  ) {
    super(message);
    this.status = status;
    this.code = code;
    if (options?.field !== undefined) this.field = options.field;
    if (options?.details !== undefined) this.details = options.details;
  }

  toBody(): ErrorBody {
    return {
      error: {
        ...this.details,
        code: this.code,
        message: this.message,
        ...(this.field === undefined ? {} : { field: this.field }),
      },
    };
  }
}

export function jsonResponse(status: number, data: unknown): StudioResponse {
  return {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(data),
  };
}

export function htmlResponse(status: number, html: string): StudioResponse {
  return { status, headers: { "Content-Type": "text/html; charset=utf-8" }, body: html };
}

export function emptyResponse(status = 204): StudioResponse {
  return { status };
}

/** The usage scan held by the running studio; routes/templates.ts (T20) fills it. */
export interface UsageState {
  /** The last finished scan; null until the first one. */
  last: ScanResult | null;
  /** The scan in progress, so two requests share one scan. */
  running: Promise<ScanResult> | null;
}

/** Everything a route needs, built once per running studio (one per test). */
export interface StudioContext {
  /** mail-kit's checkout: `templates/` and `src/templates/` live under it. */
  readonly root: string;
  /** `MAIL_KIT_STUDIO_ROOTS` split on `:`, default `$HOME/projects` (F10.4). */
  readonly scanRoots: readonly string[];
  readonly usage: UsageState;
  /** The clock: `scannedAt` and the ship branch `studio/<yyyymmdd-hhmmss>`. */
  readonly now: () => Date;
  /** Executables, run with `execFile` and argument arrays only. */
  readonly git: string;
  readonly gh: string;
  readonly node: string;
  /** The environment given to every child process. */
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly port: number;
  /**
   * `http://127.0.0.1:<port>`, the address the studio prints. A write needs `Origin` equal
   * to `http://` + its own validated `Host` (`127.0.0.1:<port>` or `localhost:<port>`).
   */
  readonly origin: string;
}

// Usage scan (studio/scan.ts, T19).

export interface RootStatus {
  readonly path: string;
  readonly found: boolean;
}

/** The imports of one consumer file from `mail-kit/templates/<project>`. */
export interface TemplateImport {
  /** The registry project of the module path. */
  readonly project: string;
  /** The names imported from it that the file passes to `renderTemplate`. */
  readonly names: readonly string[];
  /** Relative to the repository. */
  readonly file: string;
  readonly line: number;
}

/** A git repository whose `package.json` (root or tracked sub-folder) depends on `mail-kit`. */
export interface Consumer {
  /** The repository folder's name, shown as "used by <name>". */
  readonly name: string;
  /** Absolute path of the repository. */
  readonly path: string;
  /** Relative path of the `package.json` that depends on `mail-kit`. */
  readonly packageJson: string;
  /** The dependency as written, such as `github:example-owner/mail-kit#v0.1.2`. */
  readonly version: string;
  /** The tag it installs (`v0.1.2`), or null when the spec names none. */
  readonly tag: string | null;
  readonly imports: readonly TemplateImport[];
}

/** One `renderMail(` call in a consumer's tracked source (F10.5). */
export interface CodeMail {
  /** The consumer's name. */
  readonly repository: string;
  readonly file: string;
  readonly line: number;
  /** The subject when it is a string literal or a constant of the same file. */
  readonly subject: string | null;
}

export type SenderDependency = "resend" | "nodemailer";

/** A repository that sends mail without mail-kit (F10.6). */
export interface OtherSender {
  readonly name: string;
  readonly path: string;
  readonly dependencies: readonly SenderDependency[];
}

/** A repository that could not be read, or one cut at 5,000 files. */
export interface ScanWarning {
  readonly name: string;
  readonly path: string;
  readonly message: string;
}

export interface ScanResult {
  /** ISO 8601 from `ctx.now()`. */
  readonly scannedAt: string;
  readonly roots: readonly RootStatus[];
  readonly consumers: readonly Consumer[];
  readonly codeMails: readonly CodeMail[];
  readonly otherSenders: readonly OtherSender[];
  readonly warnings: readonly ScanWarning[];
}

/** What scan.ts needs from the context. */
export type ScanContext = Pick<StudioContext, "git" | "env" | "now">;

// Template store (studio/store.ts, T20).

/** What store.ts needs from the context; `root` is a temporary repository in tests. */
export type StoreContext = Pick<StudioContext, "root" | "git" | "env">;

export interface StoredTemplate {
  readonly project: string;
  readonly id: string;
  /** Relative to the root: `templates/<project>/<id>.json`. */
  readonly path: string;
  readonly template: Template;
  /** SHA-256 of the file's bytes, lowercase hex. */
  readonly hash: string;
}

// GET /api/templates and POST /api/scan (06-api 6.3).

export interface TemplateRow {
  readonly id: string;
  readonly name: string;
  readonly theme: BuiltInThemeId;
  readonly lang: Lang;
  /** The number of declared variables. */
  readonly variables: number;
  /** The file differs from `HEAD` or is untracked (F10.2). */
  readonly changed: boolean;
  /** Consumer names whose code imports this template; empty: "not used yet" (F10.3). */
  readonly usedBy: readonly string[];
}

export interface ProjectRows {
  readonly id: string;
  readonly templates: readonly TemplateRow[];
}

export interface TemplatesData {
  /** Sorted by project id, templates by id. */
  readonly projects: readonly ProjectRows[];
  readonly codeMails: readonly CodeMail[];
  readonly otherSenders: readonly OtherSender[];
  readonly roots: readonly RootStatus[];
  readonly warnings: readonly ScanWarning[];
  /** Null before the first scan finishes. */
  readonly scannedAt: string | null;
}

// Ship (studio/ship.ts, T24).

export type ShipStep =
  | "files"
  | "fetch"
  | "worktree"
  | "copy"
  | "build"
  | "verify"
  | "test"
  | "commit"
  | "push"
  | "pull-request";

export interface ShipResult {
  readonly branch: string;
  /** The draft pull request's URL. */
  readonly url: string;
  /** The release text of F12.4. */
  readonly notice: string;
}
