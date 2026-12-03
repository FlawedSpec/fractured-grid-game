/* Night cyber sky: deep indigo zenith, magenta/teal city glow at the horizon, procedural stars,
   soft drifting cloud banks lit from below by the city, and a pale moon with a halo. One sphere, one draw call. */
export function createSky(THREE, { radius = 420 } = {}) {
  const uniforms = {
    uTime: { value: 0 },
    uZenith: { value: new THREE.Color("#05030f") },
    uMid: { value: new THREE.Color("#170a33") },
    uHorizon: { value: new THREE.Color("#5a1d6e") },
    uGlowA: { value: new THREE.Color("#ff3fa4") },
    uGlowB: { value: new THREE.Color("#22c8ff") },
    uMoonDir: { value: new THREE.Vector3(-0.42, 0.46, -0.78).normalize() }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix * vec4(position,1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w; }`,
    fragmentShader: `
      uniform float uTime; uniform vec3 uZenith, uMid, uHorizon, uGlowA, uGlowB, uMoonDir; varying vec3 vDir;
      float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
      float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
        return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*noise(p); p=p*2.03+17.1; a*=.5; } return s; }
      void main(){
        vec3 d = normalize(vDir); float y = d.y;
        float az = atan(d.z, d.x);
        vec3 col = mix(uMid, uZenith, smoothstep(0.08, 0.75, y));
        col = mix(uHorizon, col, smoothstep(-0.02, 0.32, y));
        /* uneven city glow: magenta toward the north-west, teal toward the east */
        float band = exp(-max(y+0.02, 0.0)*9.0);
        float side = 0.5 + 0.5*sin(az*1.0 + 0.8);
        col += band * mix(uGlowB, uGlowA, side) * (0.55 + 0.25*sin(az*3.0+1.3));
        /* stars, sparser near the glowing horizon */
        vec2 sp = vec2(az*60.0, y*90.0);
        vec2 cell = floor(sp); float r = h21(cell);
        float star = step(0.985, r) * smoothstep(0.55, 0.0, length(fract(sp)-0.5)) * smoothstep(0.08, 0.5, y);
        star *= 0.6 + 0.4*sin(uTime*2.0 + r*60.0);
        col += star * mix(vec3(0.8,0.85,1.0), vec3(1.0,0.8,0.95), h21(cell+3.1)) * 1.4;
        /* clouds: wispy banks lit pink from below */
        vec2 cp = d.xz/(y+0.18)*1.4 + vec2(uTime*0.006, uTime*0.002);
        float c = smoothstep(0.48, 0.86, fbm(cp));
        float cl = c * smoothstep(0.02, 0.18, y) * (1.0 - smoothstep(0.55, 0.9, y));
        vec3 cloudCol = mix(vec3(0.24,0.08,0.30), vec3(0.06,0.05,0.16), smoothstep(0.05,0.5,y)) + band*uGlowA*0.25;
        col = mix(col, cloudCol, cl*0.75);
        /* moon and halo */
        float m = dot(d, normalize(uMoonDir));
        col += vec3(0.75,0.8,1.0) * smoothstep(0.9993, 0.9996, m) * 1.6;
        col += vec3(0.35,0.4,0.75) * pow(max(m,0.0), 180.0) * 0.6;
        col += vec3(0.18,0.12,0.4) * pow(max(m,0.0), 12.0) * 0.25;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 24), mat);
  mesh.name = "Night sky"; mesh.frustumCulled = false; mesh.renderOrder = -10;
  return { mesh, uniforms, update(t) { uniforms.uTime.value = t; } };
}
