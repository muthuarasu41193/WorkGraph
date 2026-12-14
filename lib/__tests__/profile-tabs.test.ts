import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { JSDOM } from "jsdom";
import { act, createElement } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import DashboardViewRouter from "../../components/dashboard/sections/DashboardViewRouter";
import { DASHBOARD_ROUTES, type DashboardRouteId } from "../dashboard-routes";

const sections = Object.fromEntries(
  DASHBOARD_ROUTES.map((route) => [route.id, createElement("p", null, route.id)]),
) as Record<DashboardRouteId, ReturnType<typeof createElement>>;

describe("opening a link to a dashboard tab", () => {
  it("shows only that tab, not the dashboard above it", async () => {
    const view = createElement(DashboardViewRouter, { sections });
    const html = renderToString(view);

    const dom = new JSDOM(`<div id="root">${html}</div>`, { url: "https://example.test/profile?view=applications" });
    Object.assign(globalThis, { window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true });
    const container = dom.window.document.getElementById("root")!;
    const root = await act(async () => hydrateRoot(container, view, { onRecoverableError: () => {} }));

    const shown = [...container.querySelectorAll<HTMLElement>(".wg-dash-views > div:not([hidden])")].map((el) => el.id);
    await act(async () => root.unmount());
    assert.deepEqual(shown, ["dashboard-view-applications"]);
  });
});
