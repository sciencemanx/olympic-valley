import * as T from "three";
import * as painted from "/painted.mjs";
import * as seven from "/seven.mjs";

const { smoothstep: ease } = T.MathUtils;

// Rounded fits to local grade profiles, in the generators' east/north frame.
// The west drive rises ~1.5 m toward the court. The walkout drops ~2.6 m
// to the northeast. The shop has a much gentler paved apron to the south.
export const sites = {
  painted: {
    address: "155 Painted Rock Ct",
    apn: "096-630-017-000",
    mod: painted,
    origin: [1620, 1054, 73],
    extent: [-20, 18, -22.8, 13],
    focus: [1.7, 6, 0.8],
    front: [-36, 18],
    rear: [145, 14],
    grade(e, n) {
      const x = e - 1620,
        y = n - 1054;
      const drive = 1.48 * ease(-y, 4, 19) * (1 - ease(x, -10, 0));
      const shoulder = 1.2 * ease(-x, 16, 20) * (1 - ease(-y, 4, 18));
      const entry = 0.26 * ease(x, -5, 5) * ease(-y, 2, 6);
      const rear = 2.6 * ease(y + 0.5 * x, -5, 9) * ease(x, -9, 0);
      const east = 2.85 * ease(x + 0.48 * Math.max(0, -y - 6), 8, 16);
      return (
        76.7 +
        shoulder +
        Math.max(drive, 0.7 * ease(-y, 16, 23)) -
        Math.max(rear, east, entry)
      );
    },
  },
  seven: {
    address: "3041 River Rd",
    apn: "096-230-036-000",
    mod: seven,
    origin: [1820, 410, 60],
    extent: [-15, 17, -14.25, 9],
    focus: [1, 4.45, 0.5],
    front: [23, 13],
    rear: [-144, 16],
    grade(e, n) {
      const x = e - 1820,
        y = n - 410;
      const apron =
        Math.min(62.03, 61.96 + 0.009 * x + 0.023 * (y + 7)) -
        0.08 * ease(x, 9, 16);
      const drop =
        2.05 * ease(y, -6, 12) * (1 - 0.54 * ease(Math.abs(x), 5, 16));
      return apron - drop;
    },
  },
};

// Both model and ground use the same illustrative grade. The edges of
// this cutaway block mark the extent of the display only.
export function ground({ origin: [e, n, h], extent: [x0, x1, y0, y1], grade }) {
  const w = x1 - x0,
    d = y1 - y0;
  const nx = Math.ceil(w * 2),
    ny = Math.ceil(d * 2);
  const g = new T.PlaneGeometry(w, d, nx, ny);
  g.rotateX(-Math.PI / 2);
  g.translate((x0 + x1) / 2, 0, -(y0 + y1) / 2);
  const p = g.attributes.position;
  const colors = [];
  const soil = new T.Color(0xbec3a7);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    p.setY(i, grade(e + x, n - z) - h);
    const variation =
      0.97 +
      0.025 * Math.sin(1.8 * x + z) * Math.sin(0.57 * z - x) +
      0.017 * Math.cos(12 * x + 8 * z);
    colors.push(soil.r * variation, soil.g * variation, soil.b * variation);
  }
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const top = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
  );
  top.receiveShadow = true;
  const rim = [];
  function side(i, j) {
    const a = [p.getX(i), p.getY(i), p.getZ(i)],
      b = [p.getX(j), p.getY(j), p.getZ(j)];
    const c = [b[0], 0, b[2]],
      f = [a[0], 0, a[2]];
    rim.push(...a, ...b, ...c, ...a, ...c, ...f);
  }
  for (let i = 0; i < nx; i++) {
    side(i, i + 1);
    side(p.count - 1 - i, p.count - 2 - i);
  }
  for (let i = 0; i < ny; i++) {
    const k = i * (nx + 1);
    side(k + nx, k + 2 * nx + 1);
    side(k + nx + 1, k);
  }
  const edges = new T.BufferGeometry();
  edges.setAttribute("position", new T.Float32BufferAttribute(rim, 3));
  edges.computeVertexNormals();
  const walls = new T.Mesh(
    edges,
    new T.MeshStandardMaterial({ color: 0xb4ab99, side: T.DoubleSide }),
  );
  top.add(walls);
  // A soft contact shadow below the display block, independent of the sun.
  const mask = document.createElement("canvas");
  mask.width = mask.height = 384;
  const ctx = mask.getContext("2d");
  ctx.filter = "blur(10px)";
  ctx.fillStyle = "rgba(25,42,35,.22)";
  ctx.fillRect(34, 34, 316, 316);
  const shade = new T.Mesh(
    new T.PlaneGeometry(w * 1.2, d * 1.2),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(mask),
      transparent: true,
      depthWrite: false,
    }),
  );
  shade.rotation.x = -Math.PI / 2;
  shade.position.set((x0 + x1) / 2, 0.001, -(y0 + y1) / 2);
  top.add(shade);
  return top;
}
