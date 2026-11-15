// Every message namespace, merged. Each namespace file owns its own keys (one owner per file).
// A key is "<namespace>.<key>", e.g. t("landing.nav.how").

import * as ask from "./ask";
import * as auth from "./auth";
import * as common from "./common";
import * as compare from "./compare";
import * as dataPage from "./dataPage";
import * as globe from "./globe";
import * as honduras from "./honduras";
import * as landing from "./landing";
import * as map from "./map";
import * as pages from "./pages";
import * as plant from "./plant";
import * as rotation from "./rotation";
import * as saved from "./saved";
import * as shared from "./shared";
import * as story from "./story";
import * as welcome from "./welcome";

export const NAMESPACES = {
  ask,
  auth,
  common,
  compare,
  dataPage,
  globe,
  honduras,
  landing,
  map,
  pages,
  plant,
  rotation,
  saved,
  shared,
  story,
  welcome,
};

type Namespaces = typeof NAMESPACES;

/** Every valid message key. */
export type MessageKey = {
  [N in keyof Namespaces]: `${N & string}.${keyof Namespaces[N]["en"] & string}`;
}[keyof Namespaces];
