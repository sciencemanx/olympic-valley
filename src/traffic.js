import * as T from "three";
import { networkPaths, paintedPaths } from "./trafficPaths.js";
import { junctionPaths } from "./junctionPaths.js";
import { drivewayPaths } from "./drivewayPaths.js";

export const trafficOptions = ["none", "light", "regular", "busy"];
export const ageOptions = ["earlier", "during", "recent"];
// Three fields share a cached patch in metric X,Z. Two channels store
// cumulative compaction and newly churned material, one stores the lip.
const center = new T.Vector2(),
  focus = new T.Vector2();
const extent = 192;
export const trackUniforms = {
  rutMap: { value: null },
  rutCenter: { value: center },
  rutFocus: { value: focus },
  rutStrength: { value: 0 },
};
export const treadGLSL = /* glsl */ `
uniform sampler2D rutMap;
uniform vec2 rutCenter,rutFocus;
uniform float rutStrength;
vec3 treads(vec2 p){
  if(rutStrength<=0.)return vec3(0.);
  vec2 d=p-rutFocus;
  if(dot(d,d)>7056.)return vec3(0.);
  vec3 stamp=textureLod(rutMap,(p-rutCenter)/${extent}.+.5,0.).rgb;
  float falloff=1.-smoothstep(55.,84.,length(d));
  // Exponential saturation prevents old ruts turning uniformly black.
  float burial=(1.-rutStrength)*.24;
  // As powder returns, a shallow single track disappears before a
  // lane that has seen many cars. Preserve fresher cuts for longer.
  float work=max(0.,stamp.x-burial*(1.-.72*stamp.y));
  float retained=work/max(.001,stamp.x);
  return vec3(1.-exp(-3.65*work),stamp.y*retained,stamp.z*mix(.5,1.,retained))*falloff*rutStrength;
}
float rutChange(vec3 track,float available){
  return min(.093,available*.48)*(-track.r+.29*track.b);
}
`;
export function trackAge(climate) {
  if (!climate.snow || climate.traffic === "none") return 0;
  const cover = climate.storm === "plowed" ? climate.refill : climate.snow * 82;
  const age =
    climate.timing === "recent" ? 0 : climate.timing === "during" ? 0.07 : 1;
  return Math.exp(-0.265 * cover * age);
}
export function ribbons(routes) {
  const xyz = [],
    metric = [],
    idx = [];
  for (let k = 0; k < routes.length; k++) {
    const { pts, kind, phase } = routes[k];
    const path = pts.map(([x, n]) => new T.Vector3(x, 0, -n));
    const curve = new T.CatmullRomCurve3(path);
    const length = path.reduce(
      (len, p, i) => len + (i ? p.distanceTo(path[i - 1]) : 0),
      0,
    );
    const count = Math.max(
      4,
      path.length,
      Math.ceil(length / (kind === "drive" ? 0.58 : 1.9)),
    );
    // Densify each leg independently so a short approach survives long
    // highway spans. Only local tangents enter the swept cross-section.
    const samples = [path[0]];
    for (let i = 1; i < path.length; i++) {
      const n = Math.max(
        1,
        Math.ceil((path[i].distanceTo(path[i - 1]) * count) / length),
      );
      for (let j = 1; j <= n; j++)
        samples.push(curve.getPoint((i - 1 + j / n) / (path.length - 1)));
    }
    let s = 0;
    const dir = new T.Vector3(),
      prev = new T.Vector3(),
      next = new T.Vector3();
    const family =
      kind === "drive" ? 0 : kind === "turn" ? 1 : kind === "local" ? 2 : 3;
    for (let i = 0; i < samples.length; i++) {
      const p = samples[i],
        a = samples[Math.max(0, i - 1)],
        b = samples[Math.min(samples.length - 1, i + 1)];
      s += p.distanceTo(a);
      dir.subVectors(b, a).normalize();
      prev.subVectors(p, a).normalize();
      next.subVectors(b, p).normalize();
      // A 2.7 m wheelbase cuts inside a turn. Limit on tight bends so
      // approximate control points do not generate spikes in the shoulder.
      const bend = T.MathUtils.clamp(
        (7.29 * (prev.x * next.z - prev.z * next.x)) /
          Math.max(0.65, a.distanceTo(b)),
        -0.49,
        0.49,
      );
      const j = xyz.length / 3;
      for (const side of [-1.93, 1.93]) {
        xyz.push(p.x - side * dir.z, 0, p.z + side * dir.x);
        metric.push(side, s, bend, phase + family * 4 + 16 * (k % 997));
      }
      if (i) idx.push(j - 2, j - 1, j, j, j - 1, j + 1);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute("metric", new T.Float32BufferAttribute(metric, 4));
  g.setIndex(idx);
  return g;
}

export function paths(roads, surveys, models, world) {
  const routes = [];
  const add = (points, { kind = "local", phase = 0 } = {}) => {
    const pts = points.filter(
      (p, i) =>
        !i ||
        Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) > 0.05,
    );
    if (pts.length > 1) routes.push({ pts, kind, phase });
  };
  networkPaths(roads, add);
  paintedPaths(surveys, add);
  junctionPaths(add);
  drivewayPaths({ ...models, world }, roads, add);
  return routes;
}

// Accumulate many drivers once per 24 m of travel or traffic preset.
// The scene itself reads just a filtered contact texture.
export function roadTraffic(renderer, roads, surveys, models, world) {
  const scene = new T.Scene(),
    camera = new T.Camera();
  const density = { value: 0 };
  const mat = new T.ShaderMaterial({
    uniforms: { origin: { value: center }, density },
    vertexShader: `
   attribute vec4 metric;
   uniform vec2 origin;
   varying vec4 fields;
   void main(){
    fields=metric;
    gl_Position=vec4((position.xz-origin)/${extent / 2}.,0.,1.);
   }`,
    fragmentShader: `
   varying vec4 fields;
   uniform float density;
   float pick(float a){return fract(sin(a*7.195)*1147.437);}
   void main(){
     float phase=mod(fields.w+.01,4.);
     float kind=floor(mod(fields.w+.01,16.)/4.);
     float key=floor((fields.w+.01)/16.)+.23;
     float s=fields.y;
     if(density<phase+.5)discard;
     float level=density-floor(phase);
     float count=level<1.5?1.:level<2.5?3.:6.;
     if(kind==3.)count+=2.;
     if(kind<1.5)count=max(1.,ceil(count*.55));
     float pack=0.,recent=0.,edge=0.;
     for(int i=0;i<8;i++){
       float a=float(i);
       if(a>=count)break;
       float seed=key+37.*a;
       float spacing=.733+.155*pick(seed+9.);
       float width=.098+.049*pick(seed+1.);
       float wander=sin(s*.125+seed)*.074+sin(s*.34+seed*.91)*.036;
       float offset=(pick(seed+3.)-.5)*.58+wander;
       if(kind==0.)offset*=.48;
       float x=fields.x-offset;
       float axle=fields.z*(.68+.38*pick(seed+4.));
       float front=abs(abs(x)-spacing);
       float rear=abs(abs(x-axle)-spacing*.979);
       float d=min(front,rear);
       // Short patches of an older pass vanish under locally deeper
       // snow. A fresh driver can cut through that same place again.
       float drift=sin(s*.31+seed*1.36)+.51*sin(s*.81+seed*.79);
       float contact=.11+.89*smoothstep(-1.37,-.37,drift+.32*sign(x));
       float touch=contact*(.76+.19*sin(s*.52+seed)+.16*sin(s*1.373+seed*3.));
       float weight=touch*(.68+.44*pick(seed+7.));
       float imprint=1.-smoothstep(width-.06,width+.083,d);
       float lip=1.-smoothstep(.01,.115,abs(d-width-.078));
       pack+=imprint*weight*.29;
       recent+=imprint*weight*(.09+.19*(a+1.)/count);
       edge+=lip*weight*.16;
     }
     gl_FragColor=vec4(pack,recent,edge,1.);
   }`,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    blendEquation: T.AddEquation,
    side: T.DoubleSide,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    forceSinglePass: true,
  });
  const mesh = new T.Mesh(ribbons(paths(roads, surveys, models, world)), mat);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const target = new T.WebGLRenderTarget(2048, 2048, { depthBuffer: false });
  const color = new T.Color();
  return (eye, aim, climate, on) => {
    const height = eye.distanceTo(aim);
    trackUniforms.rutStrength.value = on
      ? trackAge(climate) * (1 - T.MathUtils.smoothstep(height, 160, 255))
      : 0;
    if (!trackUniforms.rutStrength.value) return;
    focus.set(aim.x * 0.76 + eye.x * 0.24, aim.z * 0.76 + eye.z * 0.24);
    const x = Math.round(focus.x / 24) * 24,
      z = Math.round(focus.y / 24) * 24,
      traffic = trafficOptions.indexOf(climate.traffic);
    if (center.x === x && center.y === z && density.value === traffic) return;
    const old = renderer.getRenderTarget(),
      alpha = renderer.getClearAlpha();
    renderer.getClearColor(color);
    center.set(x, z);
    density.value = traffic;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 0);
    renderer.render(scene, camera);
    renderer.setRenderTarget(old);
    renderer.setClearColor(color, alpha);
    trackUniforms.rutMap.value = target.texture;
  };
}
