import * as T from "three";

// Context only. All openings, materials, floor divisions and trim are estimates.
// Coordinates are metres, shared across the triangles of each continuous wall.
// Keep the geometry and the authored lot replacements independent of decoration.
const common = /* glsl */ `
varying vec2 vPanel;
float variation(vec2 cell) {
  vec3 p = fract(cell.xyx * vec3(.1031, .1030, .0973));
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float band(float x, float halfWidth, float px) {
  return 1. - smoothstep(halfWidth - px, halfWidth + px, abs(x));
}
float pitchLine(float x, float pitch, float halfWidth, float px) {
  // Differentiate before fract and fade out before the courses go subpixel.
  float u = (fract(x / pitch + .5) - .5) * pitch;
  return band(u, halfWidth, px) * (1. - smoothstep(.36, .82, px / pitch));
}
`;

const roofFinish = /* glsl */ `
vec3 finishRoof(vec3 base) {
  if(vPanel.x < -9999.)return base;
  vec2 p = vPanel;
  vec2 px = max(.63 * fwidth(p), vec2(.0005));
  float detail = 1. - smoothstep(.045, .165, max(px.x, px.y));
  if (detail <= 0.) return base;
  // Dark metal with folded ribs along the pitch, or offset slate courses.
  float rib = pitchLine(p.y, .49, .013, px.y);
  float bevel = pitchLine(p.y + .026, .49, .009, px.y);
  float metal = .19 * bevel - .24 * rib;
  float course = floor(p.x / .295);
  float along = p.y + .215 * mod(course, 2.);
  float stone = variation(vec2(course, floor(along / .43))) - .5;
  float slate = .098 * stone - .18 * pitchLine(p.x, .295, .009, px.x)
              - .09 * pitchLine(along, .43, .006, px.y);
  float contrast = mix(slate, metal, smoothstep(-.012, .009, base.b - base.r));
  return base * (1. + detail * contrast);
}
`;

const wallFinish = /* glsl */ `
float paneCoverage = 0.;
varying vec4 vFacade;
varying vec3 vEntry,vBay;

float paneBox(vec2 p, vec2 radius, vec2 px) {
  return band(p.x, radius.x, px.x) * band(p.y, radius.y, px.y);
}

vec3 finishWall(vec3 paint, vec3 view) {
  vec2 p = vPanel;
  vec2 dx = dFdx(p), dy = dFdy(p);
  vec2 px = max(.63 * (abs(dx) + abs(dy)), vec2(.0005));
  float width = max(.12, vFacade.x);
  float eave = max(.15, vFacade.y);
  float seed = floor(vFacade.z * 4096. + .5) / 4096.;
  float grade = vFacade.w;
  float terrainRise = dFdx(grade) * dy.y - dFdy(grade) * dx.y;
  float det = dx.x * dy.y - dx.y * dy.x;
  float slope = abs(det) > .00000001 ? clamp(terrainRise / det, -2., 2.) : 0.;
  float footprint = max(px.x, px.y);
  float detail = 1. - smoothstep(.045, .16, footprint);
  float visible = 1. - smoothstep(.24, .75, footprint);
  float edge = min(p.x, width - p.x);
  float gradeY = p.y - grade;
  // Soft depth below the eave and where the plinth meets the slope.
  float shade = (1. - .29 * band(p.y - eave, .22, .46 + px.y))
               * (.60 + .40 * smoothstep(0., 1.1 + px.y, gradeY));
  if (visible <= 0.) return paint * shade * .88;

  vec3 trim = mix(paint * .38, vec3(.064, .044, .033), .44);
  vec3 siding = paint;
  vec3 granite = vec3(.208, .182, .151);
  if (detail > 0.) {
    bool vertical = seed < .41;
    float u = vertical ? p.x : p.y;
    float du = vertical ? px.x : px.y;
    float pitch = vertical ? .29 : .215;
    float relief = .085 * (variation(vec2(floor(u / pitch), seed * 33.)) - .5)
                  - .235 * pitchLine(u, pitch, .008, du)
                  + .108 * pitchLine(u - .019, pitch, .008, du);
    siding *= 1. + detail * relief;
    float row = floor(p.y / .29);
    float offset = p.x + mod(row, 2.) * .335;
    granite *= 1. + detail * (.25 * (variation(vec2(floor(offset / .67), row)) - .5)
             - .21 * pitchLine(p.y, .29, .011, px.y)
             - .17 * pitchLine(offset, .67, .009, px.x));
  }
  float courses = max(1., floor(eave / 3.05 + .5));
  // Fit both courses below the eave even for compact 4.6 m façades.
  // A minimum 2.52 m spacing previously pushed the upper pane into the trim.
  float storey = clamp(eave / courses, 2.28, 3.8);
  float floorId = floor(p.y / storey);
  float floorY = floorId * storey;
  float plinth = max(.39, grade + .2);
  vec3 wall = mix(granite, siding, smoothstep(plinth - px.y, plinth + px.y, p.y));
  float corner = (1. - smoothstep(.125 - px.x, .125 + px.x, edge))
               * smoothstep(plinth - px.y, plinth + px.y, p.y);
  float belt = band(p.y - eave + .103, .113, px.y);
  float header = seed < .41 ? pitchLine(p.y, storey, .054, px.y)
                * smoothstep(plinth, plinth + .14, p.y) : 0.;
  wall = mix(wall, trim, max(max(corner, belt), header) * (1. - smoothstep(.08, .35, footprint)));

  // Anchor a whole number of bays to the full edge. Suppress a bay when
  // its downhill/uphill jamb intersects grade, rather than clipping the glass.
  float count = max(1., floor(width / (2.85 + 1.22 * seed) + .42));
  float span = width / count;
  float column = floor(p.x / span);
  vec2 q = vec2(p.x - (column + .5) * span, p.y - floorY - storey * .548);
  float room = min(1.22, .337 * span);
  float style = fract(min(column,count-column-1.)*.3818359375 + seed*3.125);
  float paired = step(.56, style);
  float split = max(paired, step(.53, fract(seed * 3.71 + .23 * floorId)));
  float openingWidth = mix(.555 + .324 * style, 1.055, paired);
  vec2 size = vec2(min(room, openingWidth), (.21 + .033 * seed) * storey);
  float sill = floorY + .548 * storey - size.y;
  float highGround = grade - q.x * slope + (size.x + .12) * abs(slope);
  float center = p.x-q.x;
  bool taken = (vEntry.y>0. && abs(center-vEntry.x)<size.x+vEntry.y+.25 && sill<vEntry.z) ||
    (vBay.y>0. && abs(center-vBay.x)<size.x+vBay.y+.25 && sill<vBay.z);
  if (!taken && span > 1.65 && floorId >= 0. && sill > highGround + .35 &&
      sill + 2. * size.y < eave - .20) {
    float bay = variation(vec2(column + 55. * seed, floorId));
    float aperture = paneBox(q, size, px);
    float casing = paneBox(q, size + vec2(.103, .115), px);
    float sillBand = paneBox(q + vec2(0., size.y + .082), vec2(size.x + .16, .044), px);
    float hood = paneBox(q + vec2(.025, .053), size + vec2(.14, .18), px);
    wall *= 1. - .36 * hood * detail;
    wall = mix(wall, trim, casing);
    wall = mix(wall, trim * 2.3, sillBand * detail);
    // A cool sky gradient and a warm low reflection suggest glass without
    // scene captures, interior imagery or any inference of occupancy.
    float sky = smoothstep(-.86, .81, q.y / size.y - .55 * view.y + .26 * bay);
    float crest = .12 * sin(1.34 * p.x + seed * 27.) + .16 * sin(.9 * p.x - seed * 9.);
    float horizon = smoothstep(crest - .035 - px.y, crest + .035 + px.y, q.y - view.y * .7);
    vec3 glass = mix(vec3(.032, .041, .042), vec3(.097, .157, .183), sky);
    glass += horizon * vec3(.052, .084, .115);
    glass *= .76 + .35 * bay;
    glass *= 1. - .43 * smoothstep(size.y - .25, size.y, q.y);
    float bar = max(split * band(q.x, .026 + .042 * paired, px.x),
                    band(q.y - .32 * size.y, .021, px.y) * step(.55, seed));
    paneCoverage=aperture*(1.-bar*detail)*visible;
    wall = mix(wall, mix(glass, trim * .64, bar * detail), aperture);
  }
  return mix(paint * .88, wall, visible) * shade;
}
`;

function material(wall) {
  const mat = new T.MeshStandardMaterial({
    roughness: wall ? 0.76 : 0.81,
    metalness: 0,
    side: T.DoubleSide,
    vertexColors: true,
  });
  // Shared code, distinct program keys for the two attribute layouts.
  mat.customProgramCacheKey = () => (wall ? "alpine-wall" : "alpine-roof");
  mat.onBeforeCompile = (shader) => {
    const attrs = wall
      ? "attribute vec4 facade; varying vec4 vFacade; attribute vec3 entry,bay; varying vec3 vEntry,vBay;"
      : "";
    const assign = wall ? "vFacade = facade; vEntry=entry; vBay=bay;" : "";
    shader.vertexShader =
      "varying vec2 vPanel; " +
      attrs +
      "\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvPanel = uv; " + assign,
      );
    const fn = wall
      ? "finishWall(diffuseColor.rgb, normalize(vViewPosition))"
      : "finishRoof(diffuseColor.rgb)";
    shader.fragmentShader =
      common +
      (wall ? wallFinish : roofFinish) +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        "#include <color_fragment>\ndiffuseColor.rgb = " + fn + ";",
      );
    if (wall)
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <roughnessmap_fragment>",
        "#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.12,paneCoverage);",
      );
  };
  return mat;
}

export function facadeMaterials() {
  return { roof: material(false), wall: material(true) };
}
