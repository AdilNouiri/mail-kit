import { type HttpMethod, htmlResponse, type Route } from "../types.ts";
import { layout } from "../views/layout.ts";
import { routes as editor } from "./editor.ts";
import { routes as list } from "./list.ts";
import { routes as render } from "./render.ts";
import { routes as ship } from "./ship.ts";
import { routes as templates } from "./templates.ts";

/** Serves `GET /` only while no group defines it (until T22's list page). */
const placeholder: Route = {
  method: "GET",
  path: "/",
  handle: () =>
    htmlResponse(
      200,
      layout(
        "Templates",
        '<h1 class="text-2xl font-semibold tracking-tight">Templates</h1>' +
          '<p class="mt-1 text-sm text-muted-foreground">The list arrives with the next tasks.</p>',
      ),
    ),
};

function key(route: Route): `${HttpMethod} ${string}` {
  return `${route.method} ${route.path.replace(/:[^/]+/g, ":")}`;
}

/** Joins the groups; two groups claiming the same method and path stop the studio at start. */
export function registry(groups: readonly (readonly Route[])[]): readonly Route[] {
  const all = groups.flat();
  const seen = new Set<string>();
  for (const route of all) {
    const routeKey = key(route);
    if (seen.has(routeKey)) throw new Error(`Two studio routes claim ${routeKey}.`);
    seen.add(routeKey);
  }
  return seen.has(key(placeholder)) ? all : [...all, placeholder];
}

export const routes: readonly Route[] = registry([list, templates, render, editor, ship]);
