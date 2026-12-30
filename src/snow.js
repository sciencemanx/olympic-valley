import { trackUniforms, treadGLSL } from "./traffic.js";
import * as T from "three";

// All levels are locked to the same world lattice. A midpoint on the
// inner boundary of each outer ring keeps the curved surface continuous.
export function rings() {
  const vertices = [],
    indices = [];
  for (let tier = 0; tier < 6; tier++) {
    const n = 72,
      r = n / 2,
      step = 0.125 * 2 ** tier,
      size = n * 2 + 1;
    const start = vertices.length / 3;
    function add(i, j) {
      vertices.push(i * step, step, j * step);
      return vertices.length / 3 - 1;
    }
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) add(i, j);
    for (let j = -n; j < n; j++)
      for (let i = -n; i < n; i++) {
        if (tier && i >= -r && i < r && j >= -r && j < r) continue;
        const a = start + (j + n) * size + n + i,
          b = a + 1,
          c = a + size,
          d = c + 1;
        if (tier && i >= -r && i < r && j === r) {
          const e = add(i + 0.5, j);
          indices.push(a, c, e, e, c, b, c, d, b);
        } else if (tier && i >= -r && i < r && j === -r - 1) {
          const e = add(i + 0.5, j + 1);
          indices.push(a, c, b, c, e, b, e, d, b);
        } else if (tier && j >= -r && j < r && i === r) {
          const e = add(i, j + 0.5);
          indices.push(a, e, b, e, c, b, c, d, b);
        } else if (tier && j >= -r && j < r && i === -r - 1) {
          const e = add(i + 1, j + 0.5);
          indices.push(a, c, b, c, d, e, c, e, b);
        } else indices.push(a, c, b, c, d, b);
      }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  g.setIndex(indices);
  return g;
}

function terrainAtlas(world) {
  const { cols, rows } = world.manifest;
  const tiles = Object.values(world.tiles);
  const meta = new Float32Array(cols * rows * 4);
  const total = tiles.reduce((n, t) => n + t.h.length, 0);
  const buf = new Uint16Array(Math.ceil(total / 2048) * 2048);
  let at = 0;
  for (const t of tiles) {
    meta.set([t.n, at, 0, 0], 4 * (t.i + t.j * cols));
    buf.set(t.h, at);
    at += t.h.length;
  }
  const heights = new T.DataTexture(
    buf,
    2048,
    buf.length / 2048,
    T.RedIntegerFormat,
    T.UnsignedShortType,
  );
  const lookup = new T.DataTexture(meta, cols, rows, T.RGBAFormat, T.FloatType);
  heights.needsUpdate = lookup.needsUpdate = true;
  return { heights, lookup };
}
async function depths(grid) {
  const response = await fetch("snow-" + grid.key + ".gz");
  if (!response.ok) throw Error("Snow field " + grid.key);
  const data = new Uint8Array(
    await new Response(
      response.body.pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer(),
  );
  if (data.length !== grid.w * grid.h * 4)
    throw Error("Snow dimensions " + grid.key);
  const texture = new T.DataTexture(data, grid.w, grid.h);
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

const vertex = /* glsl */ `
uniform highp usampler2D snowHeights;
uniform sampler2D snowTiles;
uniform sampler2D field0,field1,field2,field3;
uniform vec4 window0,window1,window2,window3;
uniform vec2 originXZ;
uniform vec4 snowChannel;
varying vec3 ovSnowXYZ;
varying vec4 ovSnowShape;
float terrainSample(int id){
 return float(texelFetch(snowHeights,ivec2(id%2048,id/2048),0).x)*.02-100.;
}
// Match Terrain.grade and the split diagonal of the surveyed triangles.
float localElevation(vec2 p){
 vec2 uv=(p+vec2(8000.,4000.))/750.;
 ivec2 cell=clamp(ivec2(floor(uv)),ivec2(0),ivec2(13,8));
 vec2 meta=texelFetch(snowTiles,cell,0).xy;
 vec2 pos=clamp((uv-vec2(cell))*meta.x,vec2(0.),vec2(meta.x-.0001));
 ivec2 ij=ivec2(floor(pos));
 int stride=int(meta.x)+1;
 int id=int(meta.y)+ij.x+ij.y*stride;
 vec2 f=fract(pos);
 float a=terrainSample(id+1),b=terrainSample(id+stride);
 if(f.x+f.y<=1.)return (1.-f.x-f.y)*terrainSample(id)+f.x*a+f.y*b;
 return (f.x+f.y-1.)*terrainSample(id+stride+1)+(1.-f.y)*a+(1.-f.x)*b;
}
float gridDepth(sampler2D map,vec4 region,vec2 p,float coarse){
 vec2 uv=(p-region.xy)/region.zw;
 vec2 m=min(uv,1.-uv);
 if(min(m.x,m.y)<=0.)return coarse;
 return mix(coarse,dot(textureLod(map,uv,0.),snowChannel),smoothstep(0.,.083,min(m.x,m.y)));
}
float snowDepth(vec2 p){
 float d=dot(textureLod(field0,(p-window0.xy)/window0.zw,0.),snowChannel);
 d=gridDepth(field1,window1,p,d);
 d=gridDepth(field2,window2,p,d);
 d=gridDepth(field3,window3,p,d);
 return d;
}
float levelAt(vec2 p){return localElevation(p)+snowDepth(p);}
`;
// Both surfaces must use the same snow at the handoff. The simulated
// thickness measures the material, independently of geometric level of detail.
export const snowOptics = /* glsl */ `
float snowSoftness(float depth){
  return smoothstep(.028,.20,depth);
}
vec3 snowTint(float softness){
  return mix(vec3(.371,.464,.571),vec3(.718,.794,.894),softness);
}
float snowShade(vec2 cover){
  return 1.-.265*cover.r-.078*cover.g;
}
`;
const fragment = /* glsl */ `
varying vec3 ovSnowXYZ;
varying vec4 ovSnowShape;
uniform sampler2D woodCover;
float snowy(vec2 f){
 vec3 v=fract(f.xyx*.1031);
 v+=dot(v,v.yzx+33.33);
 return fract((v.x+v.y)*v.z);
}
float granules(vec2 u){
 vec2 i=floor(u),f=smoothstep(0.,1.,fract(u));
 return mix(mix(snowy(i),snowy(i+vec2(1,0)),f.x),mix(snowy(i+vec2(0,1)),snowy(i+1.),f.x),f.y);
}
`;
// Plow a fraction of the settled mass. A lighter pass leaves snow on
// the road and removes exactly that contribution from the shoulder.
// Additional snowfall uses the fresh receiving pattern on both surfaces.
export function snowWeights(
  channel,
  info,
  scenario,
  amount,
  left = 0,
  after = 0,
) {
  channel.set(0, 0, 0, 0);
  if (amount > 0) {
    if (scenario === "plowed") {
      channel.x = (amount * left * 122) / 157 + after * 1.22;
      channel.y = amount * (1 - left);
    } else channel.setComponent(info.scenarios.indexOf(scenario), amount);
  }
  return channel.multiplyScalar(255 * info.unit);
}

// Two regional fields carry the same depth channels to horizon shading.
// The high-resolution fields are confined to the moving surface.
export const farSnow = {
  stormWeights: { value: new T.Vector4() },
  frameDepth: { value: null },
  eastDepth: { value: null },
  bakingReady: { value: false },
};
export async function snowSurface(world) {
  const info = await fetch("snow.json").then((r) => r.json());
  const grids = info.grids;
  const maps = await Promise.all(grids.map(depths));
  const { heights, lookup } = terrainAtlas(world);
  const origin = new T.Vector2(),
    channel = farSnow.stormWeights.value;
  farSnow.frameDepth.value = maps[0];
  farSnow.eastDepth.value = maps[1];
  farSnow.bakingReady.value = true;
  const shared = {
    snowHeights: { value: heights },
    snowTiles: { value: lookup },
    originXZ: { value: origin },
    snowChannel: { value: channel },
    woodCover: { value: world.cover },
  };
  grids.forEach(({ x, y, w, h, step }, i) => {
    shared["field" + i] = { value: maps[i] };
    shared["window" + i] = { value: new T.Vector4(x, -y, w * step, h * step) };
  });
  const mat = new T.MeshLambertMaterial();
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, trackUniforms);
    s.vertexShader =
      treadGLSL +
      vertex +
      s.vertexShader
        .replace(
          "#include <beginnormal_vertex>",
          `
     vec2 wp=originXZ+position.xz;
     float snow= snowDepth(wp);
     float baseY=localElevation(wp);
     float radius=distance(cameraPosition,vec3(wp.x,baseY,wp.y));
     float influence=1.-smoothstep(135.,229.,radius);
     float depth=snow+rutChange(treads(wp),snow);
     float raised=depth*influence;
     float delta=max(.19,position.y*.94);
     vec2 off=vec2(delta,0.);
     float l=levelAt(wp-off),r=levelAt(wp+off),b=levelAt(wp-off.yx),t=levelAt(wp+off.yx);
     vec3 objectNormal=normalize(vec3(l-r,2.*delta,b-t));
     ovSnowShape=vec4(depth,clamp((l+r+b+t-4.*(baseY+snow))/delta,-1.,1.),radius,raised);
     ovSnowXYZ=vec3(wp.x,baseY+raised-.015,wp.y);
   `,
        )
        .replace("#include <begin_vertex>", "vec3 transformed=ovSnowXYZ;");
    s.fragmentShader =
      treadGLSL +
      snowOptics +
      fragment +
      s.fragmentShader
        .replace(
          "#include <color_fragment>",
          `
      float d=ovSnowShape.x;
      vec2 p=ovSnowXYZ.xz;
      if(ovSnowShape.w<.021||p.x< -8000.||p.x>2500.||p.y< -4000.||p.y>2750.)discard;
      vec3 cover=texture2D(woodCover,(vec2(8000.,2750.)+vec2(p.x,-p.y))/vec2(10500.,6750.)).rgb;
      if(cover.b>.47)discard;
      float closeDetail=1.-smoothstep(95.,180.,ovSnowShape.z);
      float crest=ovSnowShape.y*closeDetail;
      float hollow=smoothstep(.015,.66,crest);
      float ridge=smoothstep(.01,.67,-crest);
      float soften=snowSoftness(d);
      float pattern=closeDetail > 0. ? granules(p*.74+ovSnowXYZ.y*.38)-.5 : 0.;
      vec3 ice=snowTint(soften);
      ice=mix(ice,vec3(.415,.555,.733),hollow*.61);
      ice=mix(ice,vec3(.92,.94,.947),.27*ridge);
      ice*=snowShade(cover.rg);
      vec2 sastrugi=mat2(.82,.57,-.57,.82)*p;
      float detail=1.-smoothstep(30.,95.,ovSnowShape.z);
      float relief=detail > 0. ? granules(sastrugi*vec2(1.8,7.)+pattern)-.5 : 0.;
      vec3 track=treads(p);
      ice=mix(ice,vec3(.168,.238,.326),track.r*(.59-.26*soften));
      ice*=1.-.17*track.g;
      ice+=.084*track.b;
      float ridgeSurface=relief+5.*(-track.r+.21*track.b);
      diffuseColor.rgb=ice*(1.+.063*pattern*closeDetail+.062*detail*relief);
   `,
        )
        .replace(
          "#include <normal_fragment_begin>",
          `
      #include <normal_fragment_begin>
      // Add soft wind ridges to the interpolated bulk surface normals.
      vec3 dx=dFdx(vViewPosition),dy=dFdy(vViewPosition);
      vec3 u=cross(dy,normal),v=cross(normal,dx);
      float facing=dot(dx,u);
      vec2 db=vec2(dFdx(ridgeSurface),dFdy(ridgeSurface));
      normal=normalize(normal+detail*.006*(u*db.x+v*db.y)/max(abs(facing),.00001)*sign(facing));
   `,
        );
  };
  const surface = new T.Mesh(rings(), mat);
  surface.name = "Settled snow";
  surface.frustumCulled = false;
  surface.receiveShadow = true;
  // Depth-test the blanket before shading the detailed soil beneath it.
  surface.renderOrder = -2;
  world.scene.add(surface);
  return (eye, target, amount, scenario, left = 0, after = 0) => {
    snowWeights(channel, info, scenario, amount, left, after);
    surface.visible =
      amount > 0.001 &&
      Math.min(eye.y - world.grade(eye.x, -eye.z), eye.distanceTo(target)) <
        255;
    if (!surface.visible) return;

    const advance = Math.min(
      23,
      Math.hypot(target.x - eye.x, target.z - eye.z) * 0.73,
    );
    const angle = Math.atan2(target.z - eye.z, target.x - eye.x);
    origin.set(
      4 * Math.round((eye.x + advance * Math.cos(angle)) / 4),
      4 * Math.round((eye.z + advance * Math.sin(angle)) / 4),
    );
  };
}
