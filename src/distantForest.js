import * as T from "three";

// The weight of depth in the projected silhouette varies with the eye
// elevation AND the tree's aspect ratio. Draw the same branches across
// this interval, from a standing profile to a plan of the whorls.
const columns = 8,
  rows = 6,
  cellW = 96,
  cellH = 160;
const tau = 2 * Math.PI;
function ink(light, snow = 0, bark = 0) {
  const channel = (v) => Math.min(255, Math.floor(v * 255));
  return "rgb(" + [light, snow, bark].map(channel).join(",") + ")";
}
function draw(g, family, row, step) {
  let seed = 421 + Math.min(row, 4) * 343;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const slope = step / (columns - 1);
  const pos = ([x, y, z]) => [
    cellW * (0.5 + 0.4 * x),
    cellH * (0.5 - 0.4 * ((2 * y - 1) * (1 - slope) - slope * z)),
  ];
  g.save();
  g.translate(cellW * step, cellH * row);
  g.beginPath();
  g.rect(3, 4, cellW - 6, cellH - 8);
  g.clip();
  const line = (a, b, w, color) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(...pos(a));
    g.lineTo(...pos(b));
    g.stroke();
  };
  const trunk = ink(0.43, 0, 1);
  line([0, -0.02, 0], [0, 0.68, 0], row === 5 ? 2.5 : 4, trunk);
  line([0, 0.59, 0], [0, 0.99, 0], 1.45, trunk);
  if (row >= 4) {
    for (let i = 0; i < 11; i++) {
      const a = 2.39996 * i + rand() * 0.34,
        h = 0.3 + i * 0.04;
      const branch = (r, y, t) => [r * Math.cos(t), y, r * Math.sin(t)];
      const joint = branch(0.42, h + 0.13, a);
      line([0, h, 0], joint, 1.68, trunk);
      for (const sign of [-1, 1]) {
        const t = a + sign * 0.45,
          r = (0.67 + rand() * 0.26) * (1 - i * 0.042);
        const end = branch(r, h + 0.23 + rand() * 0.051, t);
        line(joint, end, 1.29, trunk);
        if (row === 5) continue;
        for (let j = 0; j < 8; j++) {
          const p = branch(
            r + rand() * 0.35 - 0.19,
            end[1] + rand() * 0.16 - 0.09,
            t + rand() - 0.5,
          );
          line(
            end,
            p,
            7 + rand() * 8,
            ink(0.33 + 0.35 * rand(), 0.11 + 0.38 * rand()),
          );
        }
      }
    }
  } else {
    for (let i = 0; i < family.tiers; i++) {
      const t = i / (family.tiers - 1),
        phase = 2.39996 * i + rand() * 1.3;
      for (let j = 0; j < family.whorl; j++) {
        const a = phase + (tau * j) / family.whorl + 0.33 * rand(),
          c = Math.cos(a),
          s = Math.sin(a);
        const y =
          family.foot +
          t * (0.988 - family.foot) +
          (0.5 - rand()) * 0.083 * (1 - t);
        const r =
          family.radius(t) * (0.61 + 0.57 * rand()) * (1 + 0.46 * t ** 6);
        const dy = Math.min(
          1 - y,
          r * (family.rise * t - family.sag + 0.038 * rand()),
        );
        const point = (u, v, up = 0) => [
          r * (c * u - s * v),
          y + dy * u - r * family.skirt * Math.abs(v) + up,
          r * (s * u + c * v),
        ];
        const level = 0.26 + 0.18 * t + 0.13 * rand(),
          cover = 0.22 + 0.16 * t + 0.56 * rand();
        const w = 1.12 + 2.28 * r;
        line(point(0, 0), point(1, 0), w, ink(level, 0.09));
        for (let k = 0; k < 9; k++) {
          const u = (k + 0.33) / 10,
            side = k % 2 ? 1 : -1;
          const p = point(u, 0),
            v = side * (0.18 + 0.39 * rand()) * (1 - 0.68 * u);
          const l = 0.11 + 0.22 * rand();
          line(
            p,
            point(u + l, v),
            w * (0.79 + rand() * 0.7),
            ink(level + 0.16 * u, 0.13 + rand() * 0.16),
          );
          if (k % 3 !== 0)
            line(
              point(u, 0, 0.006),
              point(u + l * 0.78, v * 0.57, 0.006),
              w * 1.15,
              ink(level + 0.12, cover),
            );
        }
        line(
          point(0.14, 0, 0.008),
          point(0.93, 0, 0.009),
          w * 1.45,
          ink(level + 0.09, cover),
        );
      }
    }
  }
  g.restore();
}

function silhouettes(families) {
  const canvas = document.createElement("canvas");
  canvas.width = columns * cellW;
  canvas.height = rows * cellH;
  const g = canvas.getContext("2d");
  g.lineCap = "round";
  for (let r = 0; r < rows; r++)
    for (let i = 0; i < columns; i++) draw(g, families[Math.min(r, 4)], r, i);
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  // Filter opacity and its lighting/retention values together.
  texture.premultiplyAlpha = true;
  return texture;
}

export function distantForest(
  centers,
  sizes,
  colors,
  climate,
  anchor,
  families,
  range,
) {
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", centers);
  geo.setAttribute("dimension", sizes);
  geo.setAttribute("color", colors);
  const pointScale = { value: 1 };
  const material = new T.ShaderMaterial({
    uniforms: {
      forestWeather: climate,
      pointScale,
      eye: { value: anchor },
      crowns: { value: silhouettes(families) },
    },
    vertexColors: true,
    vertexShader: `
    uniform float pointScale;
    uniform vec3 eye;
    uniform vec4 forestWeather;
    attribute vec3 dimension;
    varying vec4 shade,projection,profile;
    varying float mip, variation;
    void main(){
      vec3 delta=position-eye;
      float limit=clamp(${range.base}.+${range.factor}.*dimension.x,${range.min}.,${range.max}.);
      vec3 middle=position-vec3(0.,dimension.x*.05,0.);
      vec4 q=modelViewMatrix*vec4(middle,1.);
      if(dot(delta,delta)<limit*limit||q.z>=0.){
        gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;
      }
      gl_Position=projectionMatrix*q;
      // Project a world-vertical stem through the perspective camera.
      // Off-axis trees lean away from the nadir even at 90 degrees.
      vec2 axis=viewMatrix[1].xy-viewMatrix[1].z*(q.xy/q.z);
      float len=length(axis);
      vec2 up=len>.0001 ? axis/len : vec2(0.,1.);
      float elevation=abs(normalize(cameraPosition-middle).y);
      float width=2.*dimension.y;
      float depth=width*elevation;
      float high=max(.01,dimension.x*len+depth);
      float span=max(high,width)*1.21;
      gl_PointSize=max(1.,span*pointScale/-q.z);
      // A point can cover a tall, narrow tree. A full implicit derivative
      // selects excessively coarse levels at the edge of a projected plate.
      // Cap the footprint inside the transparent cell margin.
      mip=clamp(log2(42./max(.01,width*pointScale/-q.z)),0.,2.85);
      float seed=fract(dot(position.xz, vec2(.1737,.2689)));
      variation=seed;
      projection=vec4(up,.8*span/width,.8*span/high);
      float row=dimension.z;
      vec3 foliage=color;
      if(row>3.5){
        if(forestWeather.z>.5)row=5.;
        foliage=mix(foliage*.78,vec3(.48,.25,.041),forestWeather.y);
      }
      float fog=1.-exp(-.000000003844*q.z*q.z);
      shade=vec4(foliage,fog);
      // At the zenith use a world-fixed plan. Avoid a spinning texture
      // where the projected length of the stem tends to zero.
      float phase=seed*6.2831853;
      vec2 dir=(viewMatrix*vec4(cos(phase),0.,sin(phase),0.)).xy;
      profile=vec4(depth/high*${columns - 1}.,row,dir/max(length(dir),.001));
    }`,
    fragmentShader: `
    uniform sampler2D crowns;
    uniform vec4 forestWeather;
    varying vec4 shade,projection,profile;
    varying float mip, variation;
    vec4 panel(vec2 uv,float index){
      if(max(abs(uv.x),abs(uv.y))>.46)return vec4(0.);
      vec2 size=vec2(${columns}.,${rows}.);
      vec2 st=(vec2(index,profile.y)+.5+uv)/size;
      return textureLod(crowns,st,mip);
    }
    void main(){
      vec2 d=(gl_PointCoord-.5)*vec2(1.,-1.);
      vec2 uv=vec2(dot(d,vec2(projection.y,-projection.x)),-dot(d,projection.xy))*projection.zw;
      if(variation<.5)uv.x=-uv.x;
      float lo=min(floor(profile.x),${columns - 2}.);
      vec2 hi=uv;
      if(lo==${columns - 2}.)hi=vec2(dot(d,profile.zw),dot(d,vec2(profile.w,-profile.z)))*projection.z;
      vec4 part=mix(panel(uv,lo),panel(hi,lo+1.),profile.x-lo);
      if(part.a<(profile.y>4.5?.21:.43))discard;
      vec3 data=part.rgb/part.a;
      float snow=forestWeather.w;
      vec3 foliage=mix(shade.rgb*(.09+.66*data.r),vec3(.083,.067,.051),data.b);
      float pack=smoothstep(.635,.947,data.g+.68*snow+.09*(variation-.5))*smoothstep(.02,.28,snow)*(1.-data.b);
      vec3 frost=mix(vec3(.24,.29,.34),vec3(.79,.85,.93),data.g);
      // Hold a cool interior even where sub-pixel sprays have merged.
      // Projected side silhouettes expose less of the top than in plan.
      float fill=smoothstep(.08,.88,snow)*(.04+.17*data.r)*(1.-data.b);
      vec3 tone=mix(foliage,frost,max(fill,pack*.78));
      gl_FragColor=vec4(mix(tone,vec3(.66,.73,.80),shade.w),1.);
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Points(geo, material);
  const screen = new T.Vector2();
  mesh.onBeforeRender = (renderer, scene, camera) => {
    pointScale.value =
      renderer.getDrawingBufferSize(screen).y *
      0.5 *
      camera.projectionMatrix.elements[5];
  };
  mesh.name = "Distant forest";
  mesh.frustumCulled = false;
  return mesh;
}
