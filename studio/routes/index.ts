import type { HttpMethod, Route } from "../types.ts";
import { routes as editor } from "./editor.ts";
import { routes as list } from "./list.ts";
import { routes as render } from "./render.ts";
import { routes as ship } from "./ship.ts";
import { routes as templates } from "./templates.ts";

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
  return all;
}

export const routes: readonly Route[] = registry([list, templates, render, editor, ship]);
