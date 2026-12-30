import * as T from "three";

// The dish surface, not the foot of the tripod, is the assembly origin.
// See dossiers/streets/torch.json. Appearance and motion of a lit display
// are illustrative. The survey establishes neither a schedule nor a fuel.
export function torch() {
  const fixture = new T.Group();
  fixture.name = "North commemorative torch";
  fixture.position.set(-0.6, 3.49, 3.43);

  // Outer flare, rolled rim and shallow recessed interior. Profile ordered
  // from underside centre to upper centre so the lit interior faces up.
  const section = [
    [0, -0.264],
    [0.29, -0.264],
    [0.32, -0.24],
    [0.37, -0.218],
    [0.66, -0.17],
    [0.91, -0.094],
    [1.036, -0.035],
    [1.061, -0.032],
    [1.067, -0.011],
    [1.062, 0.006],
    [1.046, 0.012],
    [1.026, 0.008],
    [0.994, -0.02],
    [0.92, -0.051],
    [0.76, -0.085],
    [0.55, -0.12],
    [0, -0.12],
  ];
  const iron = new T.MeshStandardMaterial({
    color: 0x383535,
    roughness: 0.57,
    metalness: 0.33,
  });
  const bowl = new T.Mesh(
    new T.LatheGeometry(
      section.map(([x, y]) => new T.Vector2(x, y)),
      64,
    ),
    iron.clone(),
  );
  bowl.name = "Shallow steel cauldron";
  bowl.castShadow = bowl.receiveShadow = true;
  fixture.add(bowl);

  // Splayed tripod with a triangular collar and diagonal ties. The lower
  // joints disappear slightly into the raised planter, 0.39 m above datum.
  const bars = [],
    yAxis = new T.Vector3(0, 1, 0);
  function rod(a, b, width) {
    const center = a.clone().lerp(b, 0.5);
    const q = new T.Quaternion().setFromUnitVectors(
      yAxis,
      b.clone().sub(a).normalize(),
    );
    bars.push(
      new T.Matrix4().compose(
        center,
        q,
        new T.Vector3(width, a.distanceTo(b) + 0.012, width),
      ),
    );
  }
  const leg = (i, t) => {
    const a = (i * Math.PI * 2) / 3 + Math.PI / 6;
    const r = 0.783 - 0.526 * t;
    return new T.Vector3(Math.cos(a) * r, -3.134 + 2.884 * t, Math.sin(a) * r);
  };
  for (let i = 0; i < 3; i++) {
    rod(leg(i, 0), leg(i, 1), 0.067);
    rod(leg(i, 0.955), leg(i + 1, 0.955), 0.048);
    rod(leg(i, 0.04), leg(i + 1, 0.87), 0.026);
    rod(leg(i, 0.87), leg(i + 1, 0.04), 0.026);
  }
  const stand = new T.InstancedMesh(
    new T.CylinderGeometry(0.5, 0.5, 1, 8),
    iron,
    bars.length,
  );
  stand.name = "Braced tripod";
  bars.forEach((matrix, i) => stand.setMatrixAt(i, matrix));
  stand.castShadow = stand.receiveShadow = true;
  fixture.add(stand);

  const fire = flameVolume();
  fixture.add(fire);
  fixture.userData.flame = (seconds, lit) => {
    fire.visible = lit;
    fire.material.uniforms.seconds.value = seconds;
    // Restrict the reflected warmth to the cauldron, without a scene light.
    bowl.material.emissive.setRGB(
      lit ? 0.061 + 0.012 * Math.sin(9.8 * seconds) : 0,
      lit ? 0.009 : 0,
      0,
    );
  };
  fixture.userData.flame(0, true);
  return fixture;
}

// One texture shared between scales. Trilinear interpolation gives a smooth
// advected noise field without uploads or per-frame geometry changes.
function noiseVolume() {
  const size = 32;
  const data = new Uint8Array(size ** 3 * 4);
  let state = 1960;
  for (let i = 0; i < data.length; i++) {
    state = Math.imul(state, 1664525) + 1013904223;
    data[i] = state >>> 24;
  }
  const grid = new T.Data3DTexture(data, size, size, size);
  grid.format = T.RGBAFormat;
  grid.wrapS = grid.wrapT = grid.wrapR = T.RepeatWrapping;
  grid.magFilter = grid.minFilter = T.LinearFilter;
  grid.needsUpdate = true;
  return grid;
}

function flameVolume() {
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    uniforms: { seconds: { value: 0 }, field: { value: noiseVolume() } },
    vertexShader: `
      varying vec3 start;
      varying vec3 direction;
      void main(){
        start=position;
        direction=position-inverse(modelViewMatrix)[3].xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      uniform highp sampler3D field;
      uniform float seconds;
      varying vec3 start;
      varying vec3 direction;
      vec4 turbulence(vec3 p){return texture(field, p/32.)*2.-1.;}
      void main(){
        vec3 ray=normalize(direction);
        // Front face gives ray entry. Intersect the opposite faces in
        // fixture space so the silhouette holds up from oblique aerial views.
        vec3 exitDist=(vec3(1.27,1.12,1.27)-sign(ray)*start)/max(abs(ray),vec3(.00001));
        float ds=min(exitDist.x,min(exitDist.y,exitDist.z))/30.;
        vec3 p=start+vec3(0.,1.12,0.)+ray*(ds*.5);
        float mass=0.,peak=0.,glow=0.;
        float t=seconds;
        for(int i=0;i<30;i++){
          float h=p.y;
          vec3 flow=vec3(p.x*2.64,h*1.83-t*2.84,p.z*2.64);
          vec4 eddy=turbulence(flow+vec3(t*.42,0.,0.));
          vec4 curl=turbulence(2.26*flow+.74*eddy.xyz+vec3(0.,t*.93,t*.34));
          vec4 tip=turbulence(4.85*flow+curl.wxy);
          vec2 axis=vec2(.085*sin(4.1*h-2.23*t)+.058,.052*cos(3.7*h-2.54*t))*h;
          vec2 warped=p.xz-axis+(eddy.xz*.245+curl.xz*.11+tip.xz*.05)*(.52+h*.78);
          float flicker=eddy.w*.29+curl.y*.21+tip.w*.133;
          float fuel=1.-1.28*length(warped)-h*.647+flicker;
          fuel*=1.-smoothstep(1.67,2.22,h);
          float density=smoothstep(.01,.27,fuel);
          mass+=density*ds;
          peak=max(peak,fuel);
          glow+=exp(-3.7*dot(p.xz,p.xz)-h*3.1)*ds;
          p+=ds*ray;
        }
        float hot=clamp(peak*.91+mass*.19,0.,1.);
        vec3 rgb=mix(vec3(1.,.025,.001),vec3(1.,.305,.009),smoothstep(.09,.43,hot));
        rgb=mix(rgb,vec3(1.,.79,.109),smoothstep(.39,.72,hot));
        rgb=mix(rgb,vec3(1.,.995,.79),smoothstep(.73,1.,hot));
        float opacity=1.-exp(-9.8*mass-1.28*glow);
        if(opacity<.009)discard;
        gl_FragColor=vec4(rgb,opacity);
        #include <colorspace_fragment>
      }`,
  });
  const fire = new T.Mesh(new T.BoxGeometry(2.54, 2.24, 2.54), material);
  fire.position.y = 1.054;
  fire.name = "Simulated torch flame";
  return fire;
}
