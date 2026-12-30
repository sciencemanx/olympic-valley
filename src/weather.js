import {
  trackUniforms,
  trafficOptions,
  ageOptions,
  treadGLSL,
} from "./traffic.js";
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
const knob = (name, max, initial = 0) => {
  const value = Number(params.get(name) ?? initial);
  return Number.isFinite(value)
    ? Math.max(0, Math.min(max, Math.round(value)))
    : initial;
};
climate.residual = knob("residual", 60, 4);
climate.refill = knob("refill", 40);
// Snow on the ground can outlast snow in the canopy. These controls
// affect only the trees, leaving the road, banks and roofs unchanged.
export function canopyLoad(state) {
  const { total, after } = loading(state);
  if (!total || state.canopy === "shed") return 0;
  if (state.canopy === "light") return total * 0.43;
  if (state.canopy === "heavy") return Math.min(1, total * 1.37);
  const retention = { fresh: 1, plowed: 0.75, drift: 0.59, thaw: 0.16 };
  return Math.min(1, state.snow * retention[state.storm] + after * 1.65);
}
const presets = { canopy: "auto", traffic: "regular", timing: "during" };
for (const [name, choices] of Object.entries({
  canopy: ["auto", "shed", "light", "heavy"],
  traffic: trafficOptions,
  timing: ageOptions,
})) {
  const value = params.get(name);
  climate[name] = choices.includes(value) ? value : presets[name];
}
export function loading(state = climate) {
  const plow = state.storm === "plowed" && state.snow > 0;
  const after = plow ? state.refill / 100 : 0;
  return {
    left: plow ? state.residual / 100 : 0,
    after,
    total: Math.min(1, state.snow + after * 1.22),
  };
}
const pack = { value: 0 };
const slush = { value: 0 },
  deposit = { value: 0 };
const roadCover = { value: 0 };
const stages = {
  fresh: "Fresh",
  plowed: "Plowed",
  drift: "Wind drifts",
  thaw: "Thaw",
};
climate.storm = Object.hasOwn(stages, params.get("storm"))
  ? params.get("storm")
  : "plowed";
export function syncWeather(world, models) {
  const { season } = climate;
  const { total: snow, left, after } = loading();
  // Survey photography and contours retain their original readings.
  const amount = world.mode === 2 ? snow : 0;
  pack.value = amount;
  slush.value = amount ? (climate.snow * left * 100) / 157 : 0;
  deposit.value = amount ? after : 0;
  roadCover.value =
    climate.storm === "fresh" || climate.storm === "drift" ? 1 : 0;
  if (models)
    forestClimate(
      models.trees,
      world.mode === 2 ? season : "summer",
      amount ? canopyLoad(climate) : 0,
    );
  for (const material of new Set(
    Object.values(world.tiles).map((t) => t.mesh.material),
  ))
    groundClimate(material, season, amount, climate.storm);
}

export function weatherControls(apply) {
  const control = document.querySelector("#weather"),
    panel = document.querySelector("#conditions");
  const slider = panel.querySelector("#snow");
  const knobs = ["residual", "refill"];
  const close = () => {
    panel.hidden = true;
    control.setAttribute("aria-expanded", "false");
  };
  function display() {
    const percent = Math.round(climate.snow * 100);
    slider.value = percent;
    panel.querySelector("#tracks").hidden = !percent;
    panel.querySelector("#canopy").hidden = !percent;
    panel.querySelector("#trackAge").hidden = climate.traffic === "none";
    for (const name of Object.keys(presets))
      for (const b of panel.querySelectorAll("[data-" + name + "]"))
        b.setAttribute("aria-pressed", climate[name] === b.dataset[name]);
    panel.querySelector("#pass").hidden =
      climate.storm !== "plowed" || !percent;
    for (const k of knobs) {
      panel.querySelector("#" + k).value = climate[k];
      panel.querySelector('output[for="' + k + '"]').textContent =
        climate[k] + (k === "residual" ? "%" : " cm");
    }
    panel.querySelector("strong").textContent = percent + "%";
    control.querySelector("span").textContent =
      climate.season + (percent ? " · " + stages[climate.storm] : "");
    for (const b of panel.querySelectorAll("[data-storm]"))
      b.setAttribute("aria-pressed", b.dataset.storm === climate.storm);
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
    if (climate.storm === "plowed" || !climate.snow)
      url.searchParams.delete("storm");
    else url.searchParams.set("storm", climate.storm);
    for (const k of knobs) {
      if (
        climate.snow &&
        climate.storm === "plowed" &&
        climate[k] !== (k === "refill" ? 0 : 4)
      )
        url.searchParams.set(k, climate[k]);
      else url.searchParams.delete(k);
    }
    for (const [k, v] of Object.entries(presets)) {
      if (climate.snow && climate[k] !== v) url.searchParams.set(k, climate[k]);
      else url.searchParams.delete(k);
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
  for (const b of panel.querySelectorAll("[data-storm]"))
    b.onclick = () => {
      climate.storm = b.dataset.storm;
      if (!climate.snow) {
        climate.season = "winter";
        climate.snow = 0.64;
      }
      change();
    };
  for (const k of knobs)
    panel.querySelector("#" + k).oninput = (e) => {
      climate[k] = e.target.valueAsNumber;
      change();
    };
  for (const k of Object.keys(presets))
    for (const b of panel.querySelectorAll("[data-" + k + "]"))
      b.onclick = () => {
        climate[k] = b.dataset[k];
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
  const paved = kind === "road" || kind === "apron" || kind === "forecourt";
  const original = mat.onBeforeCompile.bind(mat);
  const key = mat.customProgramCacheKey();
  mat.customProgramCacheKey = () =>
    key + "-weather-" + kind + Boolean(shade) + glazing;
  mat.onBeforeCompile = (s, renderer) => {
    original(s, renderer);
    s.uniforms.ovPack = pack;
    s.uniforms.ovUnplowed = roadCover;
    s.uniforms.ovSlush = slush;
    s.uniforms.ovNew = deposit;
    if (shade) {
      s.uniforms.ovSky = { value: shade.texture };
      s.uniforms.ovFrame = { value: shade.frame };
    }
    if (paved) Object.assign(s.uniforms, trackUniforms);
    s.vertexShader =
      (paved ? treadGLSL : "") +
      "uniform float ovSlush,ovNew,ovPack,ovUnplowed; varying vec3 ovPoint; varying vec2 ovFace;\n" +
      s.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      ovPoint=position;
      ${
        paved
          ? `
      // Paved surfaces sit a few cm above the DEM. Lift the skin with
      // compacted residue and fresh powder so both meet the bank.
      float ridges=sin(.66*position.x+1.41*position.z)*sin(2.71*position.x-.48*position.z);
      float skin=ovSlush*(.85+.11*ridges)+ovNew*(.91+.045*ridges)+ovUnplowed*min(.052,.56*ovPack);
      ${kind === "forecourt" ? "skin*=smoothstep(-402.88,-402.45,position.z);" : ""}
      transformed.y+=skin+rutChange(treads(position.xz),skin);`
          : ""
      }
      ovFace=vec2(abs(normal.y),normal.z*sign(normal.y));`,
      );
    s.fragmentShader =
      `
      uniform float ovPack,ovUnplowed,ovSlush,ovNew;
      ${paved ? treadGLSL : ""}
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
        kind !== "lot" && kind !== "covered"
          ? `
        if(ovPack>.001 && ovFace.x>.38 ${kind === "shell" ? "&& vPanel.x > -9999." : ""}){
          float m=driftAt(xy*.51)*.20+driftAt(xy*2.9)*.07+driftAt(xy*.117)*.19-.23;
          float rate=ovPack+m-.33*(1.-ovFace.x)-.091*ovFace.y;
          ${
            paved
              ? `
          // A wet scrape reads darker than the new powder falling over it.
          float churn=driftAt(xy*vec2(9.2,2.4))-.5;
          vec3 track=treads(xy);
          float pressed=track.r;
          float compact=ovSlush*(.93+1.12*m+.18*churn)*(1.-.80*pressed);
          float crust=smoothstep(.001,.066,compact);
          vec3 ice=mix(vec3(.29,.345,.391),vec3(.56,.64,.73),smoothstep(.04,.22,compact));
          diffuseColor.rgb=mix(diffuseColor.rgb*.83,ice,crust);
          diffuseColor.rgb*=1.-.225*pressed*smoothstep(.002,.027,ovSlush);
          float skin=ovSlush+ovNew+ovUnplowed*ovPack;
          float cover=mix(smoothstep(.0,.07,ovNew*(.95+m)),smoothstep(.0,.118,ovPack*(1.+m*1.44)),ovUnplowed);
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.225,.293),.67*ovUnplowed*smoothstep(.0,.073,ovPack));
          cover*=1.-pressed*mix(.74,.29,smoothstep(.01,.16,skin));
          diffuseColor.rgb*=1.-.25*track.g*smoothstep(.003,.026,skin);
          cover+=cover*(1.-cover)*.52*track.b*smoothstep(.003,.035,skin);`
              : `
          float cover=smoothstep(.08,.52,rate)*smoothstep(.0,.16,ovPack);`
          }
          diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.783,.835,.897)*(.97+.12*m),cover);
        }
      `
          : ""
      }
      ${shade && kind !== "roof" && kind !== "covered" ? "diffuseColor.rgb*=1.-.48*ceiling();" : ""}
    `,
      );
  };
  return mat;
}
