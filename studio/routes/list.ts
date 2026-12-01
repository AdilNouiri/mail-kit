import { htmlResponse, type Route } from "../types.ts";
import { renderList } from "../views/list.ts";
import { templatesData } from "./templates.ts";

/** `GET /`, the list page (T22). */
export const routes: Route[] = [
  {
    method: "GET",
    path: "/",
    handle: async (_request, ctx) => htmlResponse(200, renderList(await templatesData(ctx))),
  },
];
