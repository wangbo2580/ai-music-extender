import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import Guide from "./Guide";
import { AcceptableUse } from "./Inside";
import { Contact } from "./Inside";
import { Cookies } from "./Inside";
import { Pricing } from "./Inside";
import { Privacy } from "./Inside";
import { Refund } from "./Inside";
import { Terms } from "./Inside";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/acceptable-use/": AcceptableUse,
  "/guide/": Guide,
  "/contact/": Contact,
  "/cookies/": Cookies,
  "/pricing/": Pricing,
  "/privacy/": Privacy,
  "/refund/": Refund,
  "/terms/": Terms,
};

