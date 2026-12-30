import * as T from "three";

// The same periodic field is shared by all patches. Store the smooth spectrum,
// finer breakup and a separate domain warp together so minification filters
// them before shading. The fine component fades to its mean in distant views.
function surfaceField() {
  const size = 256;
  let seed = 437;
  const values = new Float32Array(size * size * 4);
  const fade = (t) => t * t * (3 - 2 * t);
  function octave(channel, width, weight) {
    const n = size / width;
    const cells = Float32Array.from({ length: n * n }, () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647 - 0.5;
    });
    for (let y = 0; y < size; y++) {
      const i = Math.floor(y / width);
      const a = i * n,
        b = ((i + 1) % n) * n;
      const v = fade(y / width - i);
      for (let x = 0; x < size; x++) {
        const j = Math.floor(x / width),
          k = (j + 1) % n;
        const u = fade(x / width - j);
        const top = cells[a + j] * (1 - u) + cells[a + k] * u;
        const bottom = cells[b + j] * (1 - u) + cells[b + k] * u;
        values[(y * size + x) * 4 + channel] +=
          (top * (1 - v) + bottom * v) * weight;
      }
    }
  }
  for (const channel of [0, 2, 3]) {
    octave(channel, 32, 0.59);
    octave(channel, 16, 0.35);
    octave(channel, 8, 0.21);
    octave(channel, 4, 0.12);
  }
  octave(1, 4, 0.56);
  octave(1, 2, 0.4);
  octave(1, 1, 0.23);
  const pixels = Uint8Array.from(values, (v) =>
    Math.min(255, Math.max(0, 128 + v * 255)),
  );
  const tex = new T.DataTexture(pixels, size, size);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

let field;
const blank = new T.DataTexture(new Uint8Array(4), 1, 1);
blank.needsUpdate = true;

const landscape = /* glsl */ `
varying vec3 terrainPoint, terrainNormal;
uniform float relief;
uniform vec4 terrainClimate;
uniform sampler2D surfaceField, groundMap, baseMap, paving, habitat;

vec3 landscapeColor() {
  // Coordinates are local metres. The shared mask spans the full study area.
  vec3 p = terrainPoint;
  vec2 uv = (vec2(8000., 2750.) + vec2(p.x, -p.z)) / vec2(10500.,6750.);
  vec3 mask = texture2D(groundMap, uv).rgb;
  // Use only the broad distribution of August vegetation from 3 m imagery.
  // No photographed pixel colors enter the reconstructed surface.
  vec3 cover = textureLod(baseMap, uv, 3.55).rgb;
  float lightness = dot(cover, vec3(.32,.54,.14));
  float forest = max(smoothstep(.06,.94,mask.g), 1.-smoothstep(.105,.23,lightness));
  float lush = smoothstep(.006,.095,cover.g-cover.b);
  vec3 n = normalize(terrainNormal);
  float steep = length(n.xz);
  float upland = smoothstep(110.,240.,p.y);

  // Incommensurate scales, rotated grids and mild domain warps avoid visible
  // repeat patterns. Project some altitude into the grain on steep slopes.
  vec2 g = p.xz + vec2(.13,-.085) * p.y;
  vec4 ridge = texture2D(surfaceField,g/1741.) - .5;
  vec4 cluster = texture2D(surfaceField,mat2(.8,.6,-.6,.8)*g/173.+ridge.ba*.19) - .5;
  vec4 tuft = texture2D(surfaceField,mat2(.6,-.8,.8,.6)*g/14.7+cluster.ba*.18) - .5;
  vec4 fine = texture2D(surfaceField,g/2.61+tuft.ba*.075) - .5;
  float breakup = .58*ridge.r+.39*cluster.r+.22*tuft.r+.11*fine.r;
  float alpine = smoothstep(495.,840.,p.y+breakup*225.);
  // A short bank beside the road should read as earth. Transition to granite
  // at lower inclinations higher on the ridge.
  float exposure = steep+.29*breakup+.19*alpine+.11*ridge.g-.24*(1.-upland);
  float stone = smoothstep(.38,.68,exposure);
  stone = max(stone, alpine*smoothstep(.23,.45,lightness+.28*breakup));

  // Linear sRGB swatches for meadow grasses, dry litter and granite.
  float dry = smoothstep(.07,.85, .735-.54*lush+.21*n.z+.33*steep+breakup+.14*cluster.g);
  vec3 grass = mix(vec3(.149,.248,.085),vec3(.421,.324,.149),dry);
  vec3 soil = mix(vec3(.182,.156,.094), vec3(.36,.264,.158),.43 + cluster.b + .4*tuft.r);
  float bank = smoothstep(.26,.57,steep)*(1.-upland);
  float litter = smoothstep(.20,.85,forest*.91+.24*(1.-lush)+.60*cluster.a+.26*tuft.g+.54*bank);
  // Season controls phenology only. A storm in spring and an unsnowed
  // winter both work without changes to mesh geometry or survey overlays.
  float spring = terrainClimate.x, autumn = terrainClimate.y, winter = terrainClimate.z;
  grass = mix( grass, mix(vec3(.112,.267,.071), vec3(.273,.345,.115),dry), spring );
  grass = mix( grass, mix(vec3(.285,.223,.067), vec3(.494,.318,.121),dry), autumn );
  grass = mix( grass, mix(vec3(.197,.183,.125), vec3(.350,.294,.203),dry), winter );
  soil *= vec3(1.) + spring*vec3(-.15,-.08,-.10) + autumn*vec3(.18,.025,-.14) - winter*.18;
  vec3 meadow = mix(grass,soil,litter);
  vec3 canopy = mix(vec3(.056,.104,.065), vec3(.114,.164,.078), .45 + ridge.b);
  canopy *= vec3(1.) + spring*vec3(.03,.10,.01) + autumn*vec3(.22,-.07,-.18) + winter*vec3(-.03,-.145,.04);
  meadow = mix(meadow,canopy,forest*(.28+.72*smoothstep(85.,430.,length(cameraPosition-p))));
  vec3 granite = mix(vec3(.202,.209,.211),vec3(.49,.445,.368),.47+.8*ridge.b+.53*cluster.g);
  // Tonal variation follows local slope on exposed stone and short grass
  // clumps on the floor. Mips remove fine flecks as the view pulls back.
  granite *= 1.+.42*ridge.g+.18*cluster.b;
  meadow *= 1.+.12*fine.b+.13*tuft.a;
  vec3 ground = mix(meadow,granite,stone);
  ground *= 1. + .22*cluster.r + .10*cluster.g + .18*tuft.r + .085*tuft.g + .11*fine.r + .065*fine.g;
  // The climate field runs north to south. Wet hollows favor sedges,
  // convex shoulders expose broken granite. Yard edges are less uniform
  // than a parcel fill and avoid imposing lawn on steep or shaded slopes.
  vec4 site = texture2D(habitat, vec2(uv.x, 1. - uv.y));
  float wet = smoothstep(.04, .87, site.b + .28*cluster.b + .15*tuft.g);
  float crag = smoothstep(.15,.86,site.a + .45*breakup + .24*fine.r);
  float openSky = (1.-.84*mask.g)*(1.-.48*mask.r);
  float gentle = 1.-smoothstep(.08,.34,steep);
  float yard = gentle * openSky * smoothstep(.06,.64,site.g+.28*tuft.r+.12*cluster.a);
  float verge = smoothstep(.12,.93,site.r+.28*tuft.g);
  vec3 reeds = mix(vec3(.084,.157,.061),vec3(.215,.316,.091),.48 + .34*tuft.b + .51*cluster.g);
  reeds += vec3(.096,-.034,-.007)*autumn + vec3(.053,-.041,.022)*winter;
  ground = mix(ground,reeds,wet*(.32+.46*gentle)*(.58+.42*openSky));
  ground = mix(ground,mix(soil,grass*.86,lush),yard*.66);
  ground = mix(ground,soil*vec3(.74,.67,.61),mask.g*(1.-wet)*(.5+.33*tuft.a));
  float strata = sin((p.y*.94+ridge.g*14.+tuft.b*.31)*4.);
  ground = mix(ground,granite*(.86+.24*cluster.a+.10*fine.g+.055*strata),
               crag*(.4+.6*steep)*(1.-.57*mask.g));
  vec3 shoulder = mix(soil,granite,.54+.26*tuft.b)*(.77+.21*fine.a);
  ground = mix(ground,shoulder,verge*.82);
  vec2 siteUV = vec2((p.x+5000.)/7600.,(4000.+p.z)/6750.);
  float hard = texture2D(paving,clamp(siteUV,0.,1.)).r;
  hard *= step(0.,min(siteUV.x,siteUV.y))*step(max(siteUV.x,siteUV.y),1.);
  vec3 asphalt = vec3(.122,.117,.111)*(.97+.21*cluster.a+.21*tuft.r+.15*fine.r);
  float edge = smoothstep(.21,.59,hard+.056*fine.r);
  ground=mix(ground,asphalt,edge);
  vec3 water = mix(vec3(.042,.153,.163),vec3(.09,.236,.215),.42+cluster.b+.35*tuft.r);
  float snow = terrainClimate.w;
  if(snow > .0001) {
    // Local north is -Z. Higher ground and sheltered north-facing slopes
    // retain more snow while steep rock sheds it and pavement stays darker.
    float elevation = smoothstep(85.,850.,p.y);
    float shelter = .37*elevation-.145*n.z+.075*mask.r-.066*forest;
    float cliff = smoothstep(.33,.95,steep);
    float local = 1.-smoothstep(1100.,4600.,length(cameraPosition-p));
    float drift = .35*ridge.r+.16*ridge.g+.25*cluster.b+local*(.20*cluster.b+.24*tuft.a+.11*fine.r);
    float load = snow + shelter + drift - .35*cliff - .44*hard;
    float pack = smoothstep(.285,.63,load)*smoothstep(0.,.105,snow)*(1.-.7*cliff*cliff);
    float treeline = forest*smoothstep(130.,530.,length(cameraPosition-p));
    vec3 powder = mix(vec3(.556,.676,.837),vec3(.853,.882,.91),.61+.42*n.z+.22*cluster.g);
    powder *= (1.-.07*cliff-.068*hard-.22*treeline)*(1.+.052*tuft.a+.049*cluster.r+.03*fine.r);
    ground = mix(ground,powder,pack*(1.-.47*hard));
    water = mix(water,vec3(.09,.187,.213),snow*.65);
  }
  return mix(ground,water,mask.b) * (1. - (.42-.16*snow)*mask.r);
}
`;

// Share this value across every renderer program compiled for a patch.
export function groundClimate(material, season, snow) {
  const state = (material.userData.terrainClimate ??= {
    value: new T.Vector4(0, 0, 0, 0),
  });
  state.value.set(
    Number(season === "spring"),
    Number(season === "autumn"),
    Number(season === "winter"),
    T.MathUtils.clamp(snow, 0, 1),
  );
}

export function terrainMaterial(
  image,
  groundMap,
  baseMap = image,
  paving,
  habitat,
) {
  field ??= surfaceField();
  const m = new T.MeshLambertMaterial({ map: image });
  groundClimate(m, "summer", 0);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.terrainClimate = m.userData.terrainClimate;
    // Share the mode across programs when near shadows change the defines.
    m.userData.uniform ??= { value: m.userData.relief ?? 2 };
    shader.uniforms.relief = m.userData.uniform;
    shader.uniforms.surfaceField = { value: field };
    shader.uniforms.groundMap = { value: groundMap || blank };
    shader.uniforms.habitat = { value: habitat || blank };
    shader.uniforms.paving = { value: paving || blank };
    shader.uniforms.baseMap = { value: baseMap };
    shader.vertexShader =
      "varying vec3 terrainPoint, terrainNormal;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        terrainPoint = position;
        terrainNormal = normal;`,
      );
    shader.fragmentShader =
      landscape +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `if (relief > 1.5) {
         diffuseColor.rgb = landscapeColor();
       } else if (relief > .5) {
         float heightM = terrainPoint.y;
         float level = heightM/20.;
         float line = 1.-smoothstep(0.,max(0.0005,1.25*fwidth(level)),abs(fract(level+.5)-.5));
         vec3 base = mix(vec3(.20,.35,.27),vec3(.63,.62,.46),smoothstep(32.,510.,heightM));
         diffuseColor.rgb = mix(base,vec3(.84,.85,.78),smoothstep(430.,900.,heightM))*(1.-.29*line);
       } else {
         #include <map_fragment>
         diffuseColor.rgb = pow(diffuseColor.rgb,vec3(.92)) * vec3(.90,1.,.98);
       }`,
      );
  };
  return m;
}
