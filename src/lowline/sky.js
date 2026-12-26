/* Night cyber sky (Session 46 skyline contrast & cel-anime twilight polish):
   deep indigo zenith, luminous twilight plum/magenta/cyan horizon backlight so cel-shaded 3D distant city silhouettes
   pop with crisp figure-ground contrast, subtle far-horizon atmospheric mega-silhouettes, vertical horizon light pillars,
   procedural stars, cel-rimmed drifting cloud banks, and luminous anime moon. */
export function createSky(THREE, { radius = 420, compact = false } = {}) {
  const uniforms = {
    uTime: { value: 0 },
    uZenith: { value: new THREE.Color("#070b20") },
    uMid: { value: new THREE.Color("#1f2d62") },
    uHorizon: { value: new THREE.Color("#7c3f88") },
    uGlowA: { value: new THREE.Color("#ff7bc4") },
    uGlowB: { value: new THREE.Color("#5ef0ff") },
    uMoonDir: { value: new THREE.Vector3(-0.42, 0.44, -0.79).normalize() }
  };
  const vert = "varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }";
  const frag = [
    "uniform float uTime; uniform vec3 uZenith, uMid, uHorizon, uGlowA, uGlowB, uMoonDir; varying vec3 vDir;",
    "float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }",
    "float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);",
    "  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }",
    "float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<FG_CLOUD_OCTAVES;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=.5; } return s; }",
    "void main(){",
    "  vec3 d = normalize(vDir); float y = d.y;",
    "  float az = atan(d.z, d.x);",
    "  vec3 col = mix(uMid, uZenith, smoothstep(0.10, 0.72, y));",
    "  col = mix(uHorizon, col, smoothstep(-0.01, 0.36, y));",
    "  /* luminous anime twilight horizon backlight for crisp distant skyline figure-ground contrast */",
    "  float band = exp(-max(y + 0.01, 0.0) * 6.8);",
    "  float side = 0.5 + 0.5 * sin(az * 1.0 + 0.8);",
    "  vec3 cityHue = mix(uGlowB, uGlowA, side);",
    "  col += band * cityHue * (0.72 + 0.24 * sin(az * 3.0 + 1.3));",
    "  float horizonRim = exp(-abs(y - 0.05) * 14.0);",
    "  col += horizonRim * mix(vec3(0.45, 0.72, 0.96), vec3(0.95, 0.52, 0.84), side) * 0.32;",
    "  float pillars = pow(0.5 + 0.5 * sin(az * 11.0 + 0.4) * cos(az * 7.0 - 0.9), 4.0) * exp(-max(y, 0.0) * 9.5);",
    "  col += pillars * cityHue * 0.34;",
    "  /* far-horizon misty stepped megastructure backdrop layer behind the 3D skyline */",
    "  float segA = floor((az + 3.14159265) * 18.0);",
    "  float segB = floor((az + 3.14159265) * 34.0);",
    "  float hA = 0.045 + 0.085 * pow(h21(vec2(segA, 1.7)), 1.6);",
    "  float hB = 0.032 + 0.068 * pow(h21(vec2(segB, 4.3)), 1.4);",
    "  float farMask = max(step(y, hA) * 0.85, step(y, hB) * 0.65) * smoothstep(-0.02, 0.015, y);",
    "  vec3 farCol = mix(vec3(0.24, 0.16, 0.38), vec3(0.14, 0.14, 0.32), smoothstep(0.0, 0.13, y));",
    "  farCol += cityHue * 0.14 * exp(-max(y, 0.0) * 18.0);",
    "  col = mix(col, farCol, farMask * 0.72);",
    "  /* stars, sparser near the glowing horizon */",
    "  vec2 sp = vec2(az*60.0, y*90.0);",
    "  vec2 cell = floor(sp); float r = h21(cell);",
    "  float star = step(0.984, r) * (1.0-smoothstep(0.0,0.55,length(fract(sp)-0.5))) * smoothstep(0.10, 0.48, y);",
    "  star *= 0.65 + 0.35*sin(uTime*2.0 + r*60.0);",
    "  col += star * mix(vec3(0.82,0.88,1.0), vec3(1.0,0.82,0.96), h21(cell+3.1)) * 1.45;",
    "  /* cel-layered drifting clouds lit magenta/cyan from below and silver from moon */",
    "  vec2 cp = d.xz/max(0.12,y+0.18)*1.38 + vec2(uTime*0.006, uTime*0.002);",
    "  float rawC = fbm(cp);",
    "  float c = smoothstep(0.47, 0.84, rawC);",
    "  float celRim = smoothstep(0.58, 0.72, rawC) * (1.0 - smoothstep(0.76, 0.88, rawC));",
    "  float cl = c * smoothstep(0.05, 0.22, y) * (1.0 - smoothstep(0.56, 0.9, y));",
    "  #if FG_CLOUD_OCTAVES == 3",
    "    float silver = c * (1.0 - c) + celRim * 0.45;",
    "  #else",
    "    float silver = (1.0-smoothstep(0.52,0.75,fbm(cp+vec2(.2,-.13))))*c + celRim * 0.38;",
    "  #endif",
    "  vec3 cloudCol = mix(vec3(0.24,0.12,0.30), vec3(0.055,0.08,0.16), smoothstep(0.08,0.5,y)) + band*cityHue*0.24;",
    "  cloudCol += silver*vec3(0.16,0.18,0.30);",
    "  col = mix(col, cloudCol, cl*0.76);",
    "  /* luminous anime moon + crisp inner halo + soft outer atmospheric ring */",
    "  float m = dot(d, normalize(uMoonDir));",
    "  col += vec3(0.84,0.89,1.0) * smoothstep(0.9990, 0.99945, m) * 1.85;",
    "  col += vec3(0.42,0.48,0.86) * pow(max(m,0.0), 140.0) * 0.72;",
    "  col += vec3(0.22,0.15,0.48) * pow(max(m,0.0), 14.0) * 0.30;",
    "  gl_FragColor = vec4(col, 1.0);",
    "  #include <colorspace_fragment>",
    "}",
  ].join("\n");
  const mat = new THREE.ShaderMaterial({
    uniforms, defines: { FG_CLOUD_OCTAVES: compact ? 3 : 5 }, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: vert, fragmentShader: frag
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, compact ? 32 : 48, compact ? 16 : 24), mat);
  mesh.name = "Night sky"; mesh.frustumCulled = false; mesh.renderOrder = -10;
  return { mesh, uniforms, update(t) { uniforms.uTime.value = t; } };
}
