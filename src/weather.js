import { forestClimate } from "./forest.js";
import { groundClimate } from "./ground.js";

const seasons = { spring: 18, summer: 0, autumn: 0, winter: 85 };
const params = new URLSearchParams(globalThis.location?.search);
const season = Object.hasOwn(seasons, params.get("season"))
  ? params.get("season")
  : "summer";
const snow = Number(params.get("snow") ?? seasons[season]);
export const climate = {
  season,
  snow: Number.isFinite(snow) ? Math.min(100, Math.max(0, snow)) / 100 : 0,
};
const pack = { value: 0 };
export function syncWeather(world, models) {
  const { season, snow } = climate;
  // Survey photography and contours retain their original readings.
  const amount = world.mode === 2 ? snow : 0;
  pack.value = amount;
  if (models)
    forestClimate(models.trees, world.mode === 2 ? season : "summer", amount);
  for (const material of new Set(
    Object.values(world.tiles).map((t) => t.mesh.material),
  ))
    groundClimate(material, season, amount);
}

export function weatherControls(apply) {
  const control = document.querySelector("#weather"),
    panel = document.querySelector("#conditions");
  const slider = panel.querySelector("input");
  const close = () => {
    panel.hidden = true;
    control.setAttribute("aria-expanded", "false");
  };
  function display() {
    const percent = Math.round(climate.snow * 100);
    slider.value = percent;
    panel.querySelector("strong").textContent = percent + "%";
    control.querySelector("span").textContent = climate.season;
    control.classList.toggle("snowing", percent > 0);
    for (const b of panel.querySelectorAll("[data-season]"))
      b.setAttribute("aria-pressed", b.dataset.season === climate.season);
  }
  function change() {
    display();
    const url = new URL(location.href);
    if (climate.season === "summer" && !climate.snow) {
      url.searchParams.delete("season");
      url.searchParams.delete("snow");
    } else {
      url.searchParams.set("season", climate.season);
      url.searchParams.set("snow", slider.value);
    }
    history.replaceState(null, "", url);
    apply();
  }
  display();
  control.onclick = () => {
    panel.hidden = !panel.hidden;
    control.setAttribute("aria-expanded", !panel.hidden);
  };
  for (const button of panel.querySelectorAll("[data-season]"))
    button.onclick = () => {
      climate.season = button.dataset.season;
      climate.snow = seasons[climate.season] / 100;
      change();
    };
  slider.oninput = () => {
    climate.snow = slider.valueAsNumber / 100;
    change();
  };
  document.addEventListener("pointerdown", (e) => {
    if (!panel.contains(e.target) && !control.contains(e.target)) close();
  });
  window.addEventListener(
    "keydown",
    (e) => {
      if (e.key === "Escape" && !panel.hidden) {
        e.stopImmediatePropagation();
        close();
        control.focus();
      }
    },
    true,
  );
}

// Inputs use the published metric frame. Direct GLB geometry is already
// transformed to that frame during publishing. Surface snow is illustrative.
export function finishMaterial(mat, kind, shade = null, glazing = false) {
  const original = mat.onBeforeCompile.bind(mat);
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () =>
    key + "-weather-" + kind + Boolean(shade) + glazing;
  mat.onBeforeCompile = (s, renderer) => {
    original(s, renderer);
    s.uniforms.ovPack = pack;
    if (shade) {
      s.uniforms.ovSky = { value: shade.texture };
      s.uniforms.ovFrame = { value: shade.frame };
    }
    s.vertexShader =
      "varying vec3 ovPoint; varying vec2 ovFace;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      ovPoint=position;
      ovFace=vec2(abs(normal.y),normal.z*sign(normal.y));`,
      );
    s.fragmentShader =
      `
      uniform float ovPack;
      varying vec3 ovPoint; varying vec2 ovFace;
      ${
        shade
          ? `
      uniform sampler2D ovSky;
      uniform vec3 ovFrame;
      float occult(vec2 offset){
        vec2 st=(ovPoint.xz+offset-ovFrame.xy)*ovFrame.z;
        float gap=texture2D(ovSky,st).r-ovPoint.y;
        return smoothstep(.14,.49,gap)*mix(1.,.44,smoothstep(1.1,6.,gap));
      }
      float ceiling(){
        float tight=occult(vec2(0.));
        float shortArc=occult(vec2(.32,.19))+occult(vec2(-.19,.32))+
                       occult(vec2(-.32,-.19))+occult(vec2(.19,-.32));
        float wide=occult(vec2(.93,-.18))+occult(vec2(.18,.93))+
                   occult(vec2(-.93,.18))+occult(vec2(-.18,-.93));
        return .28*tight+.11*shortArc+.07*wide;
      }`
          : ""
      }
      float grainAt(vec2 p){
        vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
        q+=dot(q,q.yzx+19.19);
        return fract((q.x+q.y)*q.z);
      }
      float driftAt(vec2 p){
        vec2 i=floor(p), t=smoothstep(0.,1.,fract(p));
        return mix(mix(grainAt(i),grainAt(i+vec2(1,0)),t.x),
                   mix(grainAt(i+vec2(0,1)),grainAt(i+vec2(1,1)),t.x),t.y);
      }
    ` +
      s.fragmentShader.replace(
        "#include <alphatest_fragment>",
        `
      #include <alphatest_fragment>
      vec2 xy=ovPoint.xz;
      float grainFade=1.-smoothstep(.015,.12,length(fwidth(ovPoint)));
      ${
        kind === "lot"
          ? `
        // Timber, reveal shadows and approximate sky reflections on blue glazing.
        vec3 c=diffuseColor.rgb;
        float u=ovPoint.x+ovPoint.z;
        if(${glazing ? "true" : "false"} && c.b>c.g*1.18 && c.b>.11 && ovFace.x<.15){
          vec3 eye=normalize(cameraPosition-ovPoint);
          float angle=atan(eye.x,eye.z);
          float crest=.12*driftAt(vec2(11.*angle,3.))+.025*driftAt(vec2(40.*angle,4.))-.08;
          float sky=smoothstep(-.34,.19,-eye.y+crest);
          diffuseColor.rgb=mix(vec3(.065,.093,.093),vec3(.157,.244,.324),sky);
          diffuseColor.rgb+=pow(1.-abs(dot(normalize(vViewPosition),normalize(vNormal))),4.)*.14;
        }else if(c.r>c.g*1.16 && c.g>c.b*1.16 && ovFace.x<.4){
          float grain=driftAt(vec2(u*1.53,ovPoint.y*53.));
          float board=driftAt(vec2(u*.68,floor(ovPoint.y/.182)));
          diffuseColor.rgb*=.89+.22*board+grainFade*.21*(grain-.5);
        }else{
          diffuseColor.rgb*=1.+(driftAt(vec2(u*21.,ovPoint.y*44.))-.5)*grainFade*.18;
        }
      `
          : ""
      }
      ${
        kind !== "lot"
          ? `
        if(ovPack>.001 && ovFace.x>.38 ${kind === "shell" ? "&& vPanel.x > -9999." : ""}){
          float m=driftAt(xy*.51)*.20+driftAt(xy*2.9)*.07+driftAt(xy*.117)*.19-.23;
          float rate=ovPack+m-.33*(1.-ovFace.x)-.091*ovFace.y;
          float cover=${kind === "road" ? "smoothstep(.65,1.22,rate)*.72" : "smoothstep(.08,.52,rate)*smoothstep(.0,.16,ovPack)"};
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.783,.835,.897)*(.97+.12*m),cover);
        }
      `
          : ""
      }
      ${shade && kind !== "roof" ? "diffuseColor.rgb*=1.-.48*ceiling();" : ""}
    `,
      );
  };
  return mat;
}
