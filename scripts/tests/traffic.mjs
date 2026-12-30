import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { trackAge, ribbons } from "../../src/traffic.js";
import { networkPaths, paintedPaths } from "../../src/trafficPaths.js";
import { junctionPaths } from "../../src/junctionPaths.js";

const read = (path) => JSON.parse(readFileSync("dist/" + path + ".json"));
const surveys = {
  winding: read("street/winding"),
  court: read("street/court"),
};
const weather = {
  snow: 0.65,
  storm: "plowed",
  refill: 14,
  traffic: "regular",
  timing: "earlier",
};
const recent = { ...weather, timing: "recent" };
const during = { ...weather, timing: "during" };
assert(trackAge(weather) < 0.03);
assert(
  trackAge(during) > trackAge(weather) && trackAge(during) < trackAge(recent),
);
assert.equal(trackAge(recent), 1);
assert.equal(trackAge({ ...recent, traffic: "none" }), 0);
assert.equal(trackAge({ ...recent, snow: 0 }), 0);
assert(trackAge({ ...during, storm: "fresh" }) < trackAge(during));
assert.equal(trackAge({ ...weather, refill: 0 }), 1);
const routes = [];
const add = (pts, meta) => routes.push({ pts, ...meta });
paintedPaths(surveys, add);
const lot = routes.filter((r) => r.kind === "drive");
const garage = ([e, n]) => e > 1612 && e < 1614 && n > 1051 && n < 1056;
const arrivals = lot.filter((r) => garage(r.pts.at(-1)));
const departures = lot.filter((r) => garage(r.pts[0]));
assert.equal(arrivals.length, 3);
assert.equal(departures.length, 2);
assert.deepEqual(
  arrivals.filter((r) => r.phase < 2).map((r) => r.pts.at(-1)[1]),
  [1052.16, 1055.38],
);
assert(arrivals.filter((r) => r.phase < 2).every((r) => r.pts[0][1] < 1000));
assert(departures.some((r) => r.pts.at(-1)[1] < 1000));
assert(departures.some((r) => r.pts.at(-1)[0] > 1630));
const feederTurns = routes.filter((r) => r.kind === "turn");
const first = routes.length;
junctionPaths(add);
assert.equal(routes.length - first, 10);
assert(
  routes.some((r) =>
    r.pts.some(
      ([x, n]) => Math.abs(x - 1824.93) < 0.1 && Math.abs(n - 401.15) < 0.1,
    ),
  ),
);
const { roads } = read("map");
const original = JSON.stringify(roads);
networkPaths(roads, add);
assert.equal(JSON.stringify(roads), original);
const arterialPoints = routes
  .slice(first + 10)
  .filter((r) => r.kind === "arterial")
  .flatMap((r) => r.pts);
for (const turn of feederTurns) {
  const [a, b] = turn.phase ? turn.pts.slice(-2) : turn.pts;
  const near = ([x, n], p) => Math.hypot(p[0] - x, p[1] - n) < 0.02;
  const i = arterialPoints.findIndex((p) => near(a, p));
  assert(
    i >= 0 && near(b, arterialPoints[i + 1]),
    "turn should join the correct lane in direction of travel",
  );
}
for (const { pts, phase } of routes) {
  assert(phase >= 0 && phase <= 2);
  assert(pts.length >= 2);
}
const g = ribbons(routes);
const { position, metric } = g.attributes;
assert.equal(position.count, metric.count);
assert(
  position.array.every(Number.isFinite) && metric.array.every(Number.isFinite),
);
assert(g.index.array.every((i) => i < position.count));
const cut = metric.array.filter((n, i) => i % 4 === 2);
assert(cut.some((x) => x > 0.25) && cut.some((x) => x < -0.25));
assert(cut.every((x) => Math.abs(x) < 0.491));
console.log(
  "Checked snowfall timing, primary arrivals, both exits, junction and road ribbons for",
  routes.length,
  "paths.",
);
