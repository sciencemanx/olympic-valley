import * as T from "three";

// Schematic road surfaces for relief mode. No curb, paint, deck or travel inference.
// Centerlines remain visible as a map overlay above the surface.
export function streets(terrain, roads) {
  const xyz = [];
  for (const road of roads) {
    const radius =
      road.name === "RIVER RD"
        ? 5.5
        : road.name === "OLYMPIC VALLEY RD"
          ? 4.5
          : 3.15;
    const path = [],
      vec = (a, b) => new T.Vector2(b[0] - a[0], b[1] - a[1]);
    for (let i = 1; i < road.xy.length; i++) {
      const a = road.xy[i - 1],
        b = road.xy[i];
      const diff = vec(a, b),
        n = Math.ceil(diff.length() / 2);
      for (let j = 0; j < n; j++)
        path.push([a[0] + (diff.x * j) / n, a[1] + (diff.y * j) / n]);
    }
    path.push(road.xy.at(-1));
    let prev = null;
    for (let i = 0; i < path.length; i++) {
      const [x, y] = path[i];
      const step = vec(
        path[Math.max(0, i - 1)],
        path[Math.min(path.length - 1, i + 1)],
      ).normalize();
      const row = [-1, -0.5, 0, 0.5, 1].map((f) => {
        const east = x - step.y * f * radius,
          north = y + step.x * f * radius;
        return [east, terrain.grade(east, north) + 0.12, -north];
      });
      if (prev)
        for (let j = 1; j < row.length; j++) {
          xyz.push(
            ...prev[j - 1],
            ...row[j - 1],
            ...row[j],
            ...prev[j - 1],
            ...row[j],
            ...prev[j],
          );
        }
      prev = row;
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geo.computeVertexNormals();
  return new T.Mesh(
    geo,
    new T.MeshLambertMaterial({
      color: 0x77766a,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
}
