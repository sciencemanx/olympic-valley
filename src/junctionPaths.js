// Illustrative vehicle centers in local east, north metres. Hand fit to the
// NAIP road trace in streets.js, island pads in signals.js and 3041 apron.
// Traffic is illustrative. Actual journeys and turn permissions are unknown.
// Traffic level controls when a path appears. Wheel spacing belongs to the caller.
export function junctionPaths(add) {
  function path(kind, phase, points) {
    add(smooth(points), { kind, phase });
  }

  // SR 89 through lanes. Endpoints match the county strips at both seams.
  path("arterial", 0, [
    [1762.9, 60],
    [1768.1, 72],
    [1782.1, 110],
    [1796.1, 150],
    [1810.1, 191],
    [1821.6, 226.35],
    [1831.45, 255],
    [1842.55, 293],
    [1851.7, 327],
    [1861.1, 362],
    [1866.1, 390],
    [1877.1, 438],
    [1882.45, 460.33],
  ]);
  path("arterial", 0, [
    [1878.35, 460.33],
    [1872.9, 438],
    [1866.6, 412],
    [1861.9, 390],
    [1856.9, 376],
    [1851.55, 362],
    [1842.7, 327],
    [1832.8, 291],
    [1822.55, 258],
    [1815.2, 231],
    [1802.1, 194],
    [1786.8, 150],
    [1777.9, 121],
    [1771, 92],
    [1763.9, 72],
    [1758.7, 60],
  ]);

  // From the inner valley exit into the northbound lane, then the reciprocal
  // incoming sweep south of the northwest island. End branches on the main
  // strands so a second trajectory does not repaint the entire approach.
  path("turn", 0, [
    [1707.53, 251.9],
    [1720, 251.4],
    [1750, 249.65],
    [1780, 247.35],
    [1798, 245.43],
    [1812, 243.55],
    [1818, 243.15],
    [1822.4, 243.75],
    [1826.4, 246.1],
    [1829.7, 250.6],
    [1831.45, 255],
    [1834.4, 265],
  ]);
  path("turn", 0, [
    [1816.05, 209],
    [1821.6, 226.35],
    [1824.2, 235.1],
    [1824.2, 239.2],
    [1822.5, 242.4],
    [1819.7, 244.45],
    [1814.2, 246.1],
    [1798, 248.65],
    [1780, 250.95],
    [1750, 253.25],
    [1720, 254.9],
    [1707.53, 255.55],
  ]);

  // Channelized turns around the two west island noses.
  path("turn", 1, [
    [1837.4, 307],
    [1832.3, 290],
    [1826, 274],
    [1820.4, 265],
    [1814.7, 259.5],
    [1807, 255.3],
    [1797, 253.55],
    [1770, 255.35],
    [1741, 257.6],
    [1707.53, 259.35],
  ]);
  path("turn", 1, [
    [1707.53, 244.7],
    [1720, 244.2],
    [1750, 242.48],
    [1772, 241],
    [1784, 239.3],
    [1792, 236],
    [1798.6, 230.65],
    [1802.2, 224],
    [1803.8, 215],
    [1802.9, 202],
    [1800.1, 188],
  ]);

  // Additional parallel strands through the broad flares.
  path("arterial", 2, [
    [1779.2, 102],
    [1787.5, 121],
    [1800.9, 151],
    [1814.75, 194],
    [1825.45, 226],
    [1834.7, 255],
    [1845.8, 293],
    [1854.65, 327],
    [1863.3, 362],
    [1865.9, 379],
    [1867.3, 395],
  ]);
  path("turn", 2, [
    [1707.53, 248.35],
    [1720, 248],
    [1750, 246.1],
    [1780, 243.8],
    [1809, 240.8],
    [1818.3, 239.65],
    [1824.7, 240.1],
    [1829.25, 242.8],
    [1832.6, 248.2],
    [1834.7, 255],
    [1837.7, 265.4],
  ]);

  // Highway turnout around the eastern side of the planted island. Stop
  // inside the stall between 1823.75 and 1826.11, before the raised walk.
  path("drive", 1, [
    [1866.6, 412],
    [1862.6, 400],
    [1857.4, 391.4],
    [1851, 385.1],
    [1844.4, 382.4],
    [1836.8, 382.2],
    [1831.4, 383.6],
    [1828, 387.1],
    [1826.25, 391.4],
    [1825, 396.7],
    [1824.93, 401.15],
  ]);
  // The southern driveway passes the angled neighboring shops, then bends
  // east along the south edge of the shared parking area.
  path("drive", 2, [
    [1778, 254.8],
    [1769, 255.8],
    [1764.2, 258.25],
    [1761.7, 263.1],
    [1761.45, 273],
    [1764.3, 296],
    [1767.4, 312],
    [1772.4, 325.7],
    [1779.1, 334],
    [1793.1, 345.45],
    [1804.8, 355.7],
    [1807.7, 362.1],
    [1809.2, 369.8],
    [1812.8, 375.1],
    [1818.1, 377.4],
    [1835.8, 377.4],
    [1843.6, 376.5],
    [1849, 373.1],
    [1851.65, 368.1],
    [1851.55, 362],
    [1849.8, 355],
  ]);
}

// Cubic Hermite interpolation with a common tangent at each control point.
// Scale each tangent by segment length so long straights cannot distort
// tight bends. Straight segments need fewer samples than the turns.
function smooth(points) {
  const tangents = points.map((p, i) => {
    const a = points[i - 1] ?? p,
      b = points[i + 1] ?? p;
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      d = Math.hypot(dx, dy);
    return [dx / d, dy / d];
  });
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1],
      u = tangents[i],
      v = tangents[i + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const count = Math.ceil(d / (d > 12 ? 3 : 1.5));
    for (let k = 0; k < count; k++) {
      const t = k / count,
        s = 1 - t,
        r = t * t * (1 + 2 * s);
      out.push(
        a.map((x, j) => x + (b[j] - x) * r + d * s * t * (s * u[j] - t * v[j])),
      );
    }
  }
  out.push(points.at(-1));
  return out;
}
