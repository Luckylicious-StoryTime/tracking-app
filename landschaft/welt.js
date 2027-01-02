// Die 3D-Welt: ein See, sechs Blickrichtungen (alle 60 Grad ein Bereich). Alles wird live gezeichnet.
import * as T from './three.module.min.js';
import { Reflector } from './reflector.js';
const TAU = Math.PI * 2, D2R = Math.PI / 180;
export const VIEWS = { home: 0, fin: 60, body: 120, gym: 180, read: 240, free: 300 };
const calm = matchMedia('(prefers-reduced-motion: reduce)');
/* ---- Zufall und Rauschen ---- */
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
const P = (() => { const r = rng(4711), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]] } return p.concat(p) })();
const gr = (h, x, y) => { const a = (h & 15) / 16 * TAU; return Math.cos(a) * x + Math.sin(a) * y };
const fade = t => t * t * t * (t * (t * 6 - 15) + 10), mix = (a, b, t) => a + (b - a) * t;
function n2(x, y) { const X = Math.floor(x), Y = Math.floor(y), a = X & 255, b = Y & 255; x -= X; y -= Y; const u = fade(x), v = fade(y), A = P[a] + b, B = P[a + 1] + b; return 1.5 * mix(mix(gr(P[A], x, y), gr(P[B], x - 1, y), u), mix(gr(P[A + 1], x, y - 1), gr(P[B + 1], x - 1, y - 1), u), v) }
const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * n2(x, y); x = x * 2.1 + 9.7; y = y * 2.1 + 3.1; a *= .5 } return s };
const ridge = (x, y, o = 5) => { let s = 0, a = .55, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(n2(x, y)); n *= n * w; w = Math.min(1, n * 1.6); s += a * n; x = x * 2.1 + 5.3; y = y * 2.1 + 1.7; a *= .5 } return s };
const sst = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x) };
const pol = (deg, r, off = 0) => { const h = deg * D2R; return [Math.sin(h) * r + Math.cos(h) * off, -Math.cos(h) * r + Math.sin(h) * off] }; // off = seitlich
const dang = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
const sec = (d, v, w) => 1 - sst(w * .55, w, dang(d, VIEWS[v]));
/* ---- Gelaende ---- */
const PK = pol(VIEWS.gym, 38, 1.4), PH = 13.2, PW = 12.5;
function H(x, z) {
  const r = Math.hypot(x, z), d = (Math.atan2(x, -z) / D2R + 360) % 360, n = fbm(x * .18, z * .18), vil = sec(d, 'read', 27);
  const Rs = 22 + 2.2 * n2(x * .09 + 40, z * .09) - 1.2 * vil;
  let h = -1 + 1.5 * sst(Rs - 2, Rs + 2, r) + .5 * n * sst(Rs, Rs + 5, r);
  const plain = Math.max(vil, sec(d, 'fin', 24), sec(d, 'body', 24) );
  h += sst(27, 46, r) * (3.2 + 2.6 * n2(x * .06, z * .06)) * (1 - .8 * plain);
  const amp = 9.5 - 6 * sec(d, 'fin', 28) - 6 * sec(d, 'body', 28) - 5 * sec(d, 'gym', 28) - 2.5 * vil;
  h += sst(40, 60, r) * amp * (.35 + .95 * ridge(x * .05 + 3, z * .05)) * (1 - .3 * sst(75, 95, r));
  h += vil * Math.max(0, Math.min(17, r - 24.3)) * .40;
  const k = Math.hypot(x - PK[0], z - PK[1]) / PW;
  if (k < 1) h = Math.max(h, .5 + PH * (1 - k) ** 1.08 * (1 + .16 * (ridge(x * .22, z * .22) - .8) * Math.min(1, k * 4)));
  return h;
}
/* ---- Gemeinsame Regler fuer alle Materialien ---- */
const U = { uT: { value: 0 }, uWind: { value: 1 }, uSnow: { value: 1 }, uLine: { value: 6 }, uGrass: { value: new T.Color('#79b04a') }, uRock: { value: new T.Color('#85898f') }, uSand: { value: new T.Color('#cdb98c') }, uLeafA: { value: new T.Color('#5fa23c') }, uLeafB: { value: new T.Color('#86b84a') }, uLeaf: { value: 1 } };
const SNOWFN = `uniform float uSnow,uLine;varying vec3 vWp;`;
function mat(o = {}, kind = 'std', extra = {}) {
  const m = new T.MeshLambertMaterial(o);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, extra);
    let vs = `varying vec3 vWp;varying float vR;uniform float uT,uWind,uLeaf;\n` + s.vertexShader, pos = '';
    if (kind === 'tree' || kind === 'leaf') pos = `vec3 ip=vec3(instanceMatrix[3]);vR=fract(sin(dot(ip.xz,vec2(12.9,78.2)))*43758.5);${kind === 'leaf' ? 'transformed*=uLeaf;' : ''}float q=max(0.,transformed.y);transformed.xz+=vec2(sin(uT*1.1+ip.x*.35+ip.z*.2),cos(uT*.9+ip.z*.4))*q*q*.018*uWind;`;
    vs = vs.replace('#include <begin_vertex>', `#include <begin_vertex>\nvR=0.;${pos}`).replace('#include <project_vertex>', `#include <project_vertex>\nvec4 wq=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwq=instanceMatrix*wq;\n#endif\nvWp=(modelMatrix*wq).xyz;`);
    s.vertexShader = vs;
    const ground = `float nn=sin(vWp.x*1.7+sin(vWp.z*1.3))*sin(vWp.z*1.9+sin(vWp.x*.9));vec3 g=uGrass*(1.+.12*nn);float ro=max(1.-smoothstep(.70,.88,wn.y),smoothstep(4.2,6.6,vWp.y+nn*.5));vec3 c=mix(g,uRock*(1.+.06*nn),ro);c=mix(uSand,c,smoothstep(.05,.34,vWp.y));float sn=max(uSnow*smoothstep(.5,.72,wn.y+nn*.04)*smoothstep(-.02,.12,vWp.y),smoothstep(uLine,uLine+1.5,vWp.y+nn*.35)*smoothstep(.34,.58,wn.y+nn*.05));diffuseColor.rgb=mix(c,vec3(.86,.91,.97),sn);`;
    const std = `${kind === 'leaf' ? 'diffuseColor.rgb*=mix(uLeafA,uLeafB,vR);' : ''}${kind === 'plain' ? '' : `diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.91,.97),uSnow*${kind==='tree'?'smoothstep(.56,.8,wn.y+vR*.12)':'smoothstep(.3,.62,wn.y)'});`}`;
    s.fragmentShader = `uniform vec3 uGrass,uRock,uSand,uLeafA,uLeafB;varying float vR;${SNOWFN}\n` + s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nvec3 wn=normalize((vec4(normal,0.)*viewMatrix).xyz);${kind === 'ground' ? ground : std}`);
  };
  m.customProgramCacheKey = () => kind; return m;
}
const M = { ground: mat({}, 'ground'), pine: mat({ flatShading: true, side: T.DoubleSide }, 'tree'), leaf: mat({ flatShading: true }, 'leaf'), obj: mat({ vertexColors: true, flatShading: true }), plain: mat({ vertexColors: true, flatShading: true }, 'plain') };
/* ---- kleine Bauhelfer ---- */
function merge(list) { // [geometrie, farbe, matrix]
  const p = [], n = [], c = [], v = new T.Vector3(), nm = new T.Matrix3();
  for (let [g, col, m] of list) { g = g.index ? g.toNonIndexed() : g; col = new T.Color(col); m = m || new T.Matrix4(); nm.getNormalMatrix(m); const a = g.attributes.position, b = g.attributes.normal; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(m); p.push(v.x, v.y, v.z); v.fromBufferAttribute(b, i).applyMatrix3(nm).normalize(); n.push(v.x, v.y, v.z); c.push(col.r, col.g, col.b) } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3)); return g;
}
const mx = (x, y, z, ry = 0, s = 1, rx = 0, rz = 0) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), Array.isArray(s) ? new T.Vector3(...s) : new T.Vector3(s, s, s));
const box = (w, h, d) => new T.BoxGeometry(w, h, d);
function gable(w, d, h, t) { // Satteldach
  const s = new T.Shape(); s.moveTo(-d / 2, 0); s.lineTo(0, h); s.lineTo(d / 2, 0); s.lineTo(d / 2, -t); s.lineTo(0, h - t * 1.3); s.lineTo(-d / 2, -t); s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return g;
}
function wedge(w, d, h) { const s = new T.Shape(); s.moveTo(-d / 2, 0); s.lineTo(0, h); s.lineTo(d / 2, 0); s.closePath(); const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return g }
const glowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c) })();

export function createWorld(canvas, labelRoot) {
  const ren = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.shadowMap.autoUpdate = false;
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(46, 1, .3, 420); cam.rotation.order = 'YXZ'; cam.layers.enable(1);
  sc.fog = new T.Fog('#bfe0ea', 22, 125);
  const sun = new T.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 30, bottom: -30, near: 1, far: 150 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .05;
  const hemi = new T.HemisphereLight('#cfe4f0', '#5d6b58', 2); sc.add(sun, sun.target, hemi);
  /* Himmel */
  const SU = { c0: { value: new T.Color() }, c1: { value: new T.Color() }, c2: { value: new T.Color() }, sunD: { value: new T.Vector3(0, 1, 0) }, sunC: { value: new T.Color('#fff3c4') }, sunA: { value: 1 }, moonD: { value: new T.Vector3() }, moonA: { value: 0 }, star: { value: 0 }, flash: { value: 0 }, uT: U.uT };
  const sky = new T.Mesh(new T.SphereGeometry(360, 40, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: SU, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 d;uniform vec3 c0,c1,c2,sunD,sunC,moonD;uniform float sunA,moonA,star,uT,flash;
  float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}
  void main(){vec3 n=normalize(d);float y=max(n.y,0.);vec3 c=mix(c0,c1,smoothstep(0.,.19,y));c=mix(c,c2,smoothstep(.15,.46,y));
  float s=dot(n,normalize(sunD));c+=sunC*sunA*(.42*pow(max(s,0.),110.)+.10*pow(max(s,0.),12.));c=mix(c,mix(sunC,vec3(1.),.55),sunA*smoothstep(.9990,.9994,s));
  vec3 q=n*95.;vec3 id=floor(q);float r=h3(id);if(r>.985){float dd=length(fract(q)-.5);c+=star*vec3(.85,.92,1.)*smoothstep(.26,.0,dd)*(.55+.45*sin(uT*(1.+r*2.)+r*900.))*smoothstep(.04,.2,n.y);}
  float m=dot(n,normalize(moonD));c+=vec3(.55,.68,.85)*moonA*.35*pow(max(m,0.),70.);float md=smoothstep(.99905,.9992,m);vec3 mc=vec3(.90,.85,.68)*(.86+.14*sin(n.x*130.)*sin(n.y*110.+1.));c=mix(c,mc,md*moonA);
  c+=flash*vec3(.35,.4,.5);gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }` })); sky.renderOrder = -10; sky.frustumCulled = false; sc.add(sky);
  /* Boden */
  {
    const nA = 420, nR = 104, p = [], ix = []; for (let j = 0; j < nR; j++) { const r = 15 + 82 * (j / (nR - 1)) ** 1.5; for (let i = 0; i < nA; i++) { const a = i / nA * TAU, x = Math.sin(a) * r, z = -Math.cos(a) * r; p.push(x, H(x, z), z) } }
    for (let j = 0; j < nR - 1; j++)for (let i = 0; i < nA; i++) { const a = j * nA + i, b = j * nA + (i + 1) % nA, c = a + nA, d = b + nA; ix.push(a, b, c, b, d, c) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new T.Mesh(g, M.ground); M.ground.side = T.DoubleSide; m.receiveShadow = m.castShadow = true; sc.add(m);
  }
  /* Wasser */
  const WU = { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uT: { value: 0 }, uDeep: { value: new T.Color('#1f6f8c') }, uRain: { value: 0 }, uW: { value: 1 }, uLum: { value: 1 } };
  const water = new Reflector(new T.CircleGeometry(40, 64), { textureWidth: 512, textureHeight: 512, clipBias: .003, multisample: 0, shader: { name: 'See', uniforms: WU, vertexShader: 'uniform mat4 textureMatrix;varying vec4 vU;varying vec3 vP;void main(){vU=textureMatrix*vec4(position,1.);vP=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `uniform sampler2D tDiffuse;uniform vec3 uDeep;uniform float uT,uRain,uW,uLum;varying vec4 vU;varying vec3 vP;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
  float ring(vec2 p,float t){vec2 i=floor(p);float r=h(i);vec2 c=vec2(h(i+3.1),h(i+7.7))*.5+.25;float a=fract(t*.9+r);float d=length(fract(p)-c);return smoothstep(.05,.0,abs(d-a*.3))*(1.-a);}
  void main(){vec3 v=cameraPosition-vP;float dist=length(v);v/=dist;vec2 p=vP.xz;float w=(n(p*vec2(.9,.9)+vec2(uT*.35,uT*.22))+.5*n(p*2.3-vec2(uT*.5,-uT*.3)))/1.5-.5;float w2=n(p*1.3+vec2(-uT*.3,uT*.4))-.5;
  vec2 uv=vU.xy/vU.w;float k=mix(.030,.012,smoothstep(6.,24.,dist))*(.6+.7*uW);uv+=vec2(w2*.5,w)*k;float rg=0.;if(uRain>.01){rg=ring(p*1.6,uT)+ring(p*2.3+4.,uT*1.2);rg*=uRain*smoothstep(26.,7.,dist);uv+=rg*.01;}
  vec3 r=texture2D(tDiffuse,uv).rgb;float f=mix(.32,.92,pow(1.-clamp(v.y,0.,1.),3.));vec3 c=mix(uDeep,r,f);c+=max(0.,w-.2)*.22*uLum+rg*.16*uLum;gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  }` } }); water.rotation.x = -Math.PI / 2; water.position.y = .0; sc.add(water);
  /* Baeume in 24 Kuchenstuecken, damit nur Sichtbares gezeichnet wird */
  {
    const pine = (lv, sg) => { const r = rng(lv * 7 + sg), l = []; for (let k = 0; k < lv; k++) { const q = 1 - k / (lv + .3), g = new T.ConeGeometry(.64 * q, 1.95 / lv + .32, sg, 1, true); const a = g.attributes.position; for (let i = 0; i < a.count; i++)if (a.getY(i) < 0) { const f = i % 2 ? 1.14 : .84; a.setX(i, a.getX(i) * f); a.setZ(i, a.getZ(i) * f) } a.setX(sg, a.getX(0)); a.setZ(sg, a.getZ(0)); l.push([g, '#fff', mx(0, .5 + k * 1.72 / lv, 0, r() * 6)]) } return merge(l) };
    const leaf = d => merge([[0, 1.25, 0, .58], [.36, .98, .1, .42], [-.34, 1, -.05, .44], ...(d ? [[.05, .95, .32, .38], [.08, .98, -.3, .4]] : [])].map(([x, y, z, r]) => [new T.IcosahedronGeometry(r, d), '#fff', mx(x, y, z, x * 9)]));
    const geo = { pn: pine(5, 10), pf: pine(3, 7), ln: leaf(1), lf: leaf(0) }, N = 24, b = {}; const R = rng(99), cp = new T.Color();
    const put = (x, z, s, lf) => { const r = Math.hypot(x, z), d = (Math.atan2(x, -z) / D2R + 360) % 360, k = (lf ? 'l' : 'p') + (r < 33 ? 'n' : 'f') + Math.floor(d / (360 / N)); (b[k] ||= []).push([x, H(x, z) - .08, z, s, R() * 6, R()]) };
    let c = 0; for (let t = 0; t < 90000 && c < 11500; t++) {
      const r = 22 + 44 * R() ** .8, a = R() * 360, [x, z] = pol(a, r), h = H(x, z); if (h < .38 || h > 5.6 + n2(x * .3, z * .3)) continue;
      if (fbm(x * .13 + 5, z * .13) < (r > 30 ? -.16 : -.02)) continue;
      const sl = Math.abs(H(x + .3, z) - h) + Math.abs(H(x, z + .3) - h); if (sl > .5) continue;
      if (sec(a, 'read', 24) > .25 && r < 45) continue; if (sec(a, 'fin', 26) > .2 && (r > 25.5 && r < 47 || r < 25.5 && R() < .6)) continue; if (sec(a, 'body', 30) > .2 && (r > 25 && r < 46 || r < 25 && R() < .6)) continue;
      if (dang(a, 6) < 7 && r < 25) continue;
      put(x, z, (.7 + R() * .6) * (r < 30 ? 1.15 : 1), R() < (r < 36 ? .32 : .14)); c++
    }
    for (const [x, z, s] of [[1.0, -21.6, 1.5], [4.2, -21.4, 1.75], [4.5, -20.3, 1.1], [1.5, -22.3, 1.9], [3, -22.5, 1.7]]) put(x, z, s, false);
    const col = { p: '#2c6b45', l: '#ffffff' }; for (const k in b) { const g = geo[k.slice(0, 2)], im = new T.InstancedMesh(g, k[0] === 'p' ? M.pine : M.leaf, b[k].length); b[k].forEach(([x, y, z, s, q, v], i) => { im.setMatrixAt(i, mx(x, y, z, q, s)); im.setColorAt(i, cp.set(col[k[0]]).multiplyScalar(.72 + v * .6)) }); im.castShadow = true; im.receiveShadow = k[1] === 'n'; im.computeBoundingSphere(); sc.add(im) }
  }
  /* Huette, Steg, Boot */
  const lamp = new T.MeshBasicMaterial({ color: '#ffc45e', fog: false }), [hx, hz] = [2.35, -20.2]; let boat; const houseParts = (wall, roof) => [[box(1.95, 1.5, 1.45), wall, mx(0, .4, 0)], [wedge(1.93, 1.43, .72), wall, mx(0, 1.14, 0)], [gable(2.4, 2.0, .98, .12), roof, mx(0, 1.06, 0)], [box(.26, 1, .26), '#8a7772', mx(.6, 1.9, -.3)]];
  const winFrames = [[box(.48, .46, .06), '#f4e6d0', mx(-.55, .62, .74)], [box(.48, .46, .06), '#f4e6d0', mx(.5, .62, .74)], [box(.36, .74, .06), '#4a2c22', mx(-.03, .36, .74)]];
  {
    const isl = new T.Mesh(new T.SphereGeometry(1, 28, 14), M.ground); isl.scale.set(2.7, .62, 2.1); isl.position.set(hx, .0, hz); isl.receiveShadow = true; sc.add(isl);
    const h = new T.Mesh(merge([...houseParts('#8d5b3c', '#5c3b36'), ...winFrames]), M.obj); h.position.set(hx, .55, hz); h.rotation.y = .28; h.castShadow = h.receiveShadow = true; sc.add(h);
    const w = new T.Mesh(merge([[box(.36, .34, .05), '#fff', mx(-.55, .62, .77)], [box(.36, .34, .05), '#fff', mx(.5, .62, .77)]]), lamp); w.position.copy(h.position); w.rotation.copy(h.rotation); sc.add(w);
    const j = []; for (let i = 0; i < 8; i++) { const x = hx - 2.0 - i * .3, z = hz + 1.25 + i * .1; j.push([box(.25, .07, .7), i % 2 ? '#9a7450' : '#8f6b49', mx(x, .2, z, -.3)]); if (i % 3 === 0) for (const d of [-.28, .28]) j.push([new T.CylinderGeometry(.045, .045, .9, 6), '#6d5038', mx(x, 0, z + d)]) } const jm = new T.Mesh(merge(j), M.obj); jm.castShadow = true; sc.add(jm);
    const p = [], ix = [], L = 12; for (let k = 0; k <= L; k++) { const u = k / L * 2 - 1, w = .36 * (1 - Math.abs(u) ** 2.6), t = .3 + .13 * u * u; for (const [a, b] of [[-w, t], [-w * .6, .03], [w * .6, .03], [w, t]]) p.push(u * 1.05, b, a) } for (let k = 0; k < L; k++)for (let q = 0; q < 3; q++) { const a = k * 4 + q; ix.push(a, a + 1, a + 4, a + 1, a + 5, a + 4) }
    const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(p, 3)); bg.setIndex(ix); bg.computeVertexNormals(); boat = new T.Group(); const bm = new T.Mesh(bg, new T.MeshLambertMaterial({ color: '#cf4a30', side: T.DoubleSide })); const seat = new T.Mesh(box(.18, .05, .56), new T.MeshLambertMaterial({ color: '#e7cfa6' })); seat.position.y = .22; boat.add(bm, seat); boat.position.set(-1.75, -.02, -17.3); boat.rotation.y = -.35; sc.add(boat);
  }
  const glow = (x, y, z, s, c = '#ffb95a') => { const m = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: c, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false })); m.position.set(x, y, z); m.scale.setScalar(s); sc.add(m); return m }, hutGlow = [glow(hx - .35, 1.2, hz + 1.1, 2.6), glow(hx + .7, 1.2, hz + .85, 2.6)];
  const smoke = Array.from({ length: 9 }, () => { const m = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: '#fff', transparent: true, depthWrite: false, opacity: .3 })); m.layers.set(1); sc.add(m); return m });
  /* Wolken */
  const clouds = [], cloudMat = new T.MeshLambertMaterial({ color: '#fff', emissive: '#fff', emissiveIntensity: .25, fog: false }); {
    const g = new T.IcosahedronGeometry(1, 2); g.setAttribute('normal', g.attributes.position.clone()); const R = rng(31);
    for (let c = 0; c < 46; c++) { const im = new T.InstancedMesh(g, cloudMat, 15); for (let k = 0; k < 15; k++) { const u = (k + .5) / 7.5 - 1, w = 1 - u * u, r = (.26 + .5 * w) * (.8 + R() * .45); im.setMatrixAt(k, mx(u * 1.75 + (R() - .5) * .3, r * .55 + R() * .42 * w, (R() - .5) * 1.1, 0, [r * 1.1, r * .82, r])) } im.userData = { a: c * 137.5 % 360, r: 78 + R() * 26, y: 19 + R() * 21, s: 2.6 + R() * 2.6, v: .22 + R() * .25, k: 0 }; im.frustumCulled = false; clouds.push(im); sc.add(im) }
  }
  /* Finanzberge, Gewichtskamm */
  const mGr = (line, o = {}) => { const e = { uLine: { value: line } }; const m = mat({ side: T.DoubleSide, ...o }, 'ground', e); return m };
  const peakMat = mGr(3.9), finG = pol(VIEWS.fin, 36.5), fins = [-4.5, .2, 4.6].map((off, i) => { const [x, z] = pol(VIEWS.fin, 36.5, off), p = [], ix = [], nA = 84, nR = 34, w = [6.6, 5.6, 6.2][i]; for (let j = 0; j <= nR; j++)for (let k = 0; k < nA; k++) { const a = k / nA * TAU, q = j / nR, X = Math.cos(a) * q * w, Z = Math.sin(a) * q * w; p.push(X, Math.max(-.05, (1 - q) ** 1.02 * (1 + .5 * (ridge((X + i * 20) * .3, Z * .3) - .75) * Math.min(1, q * 4))) - q * .03, Z) } for (let j = 0; j < nR; j++)for (let k = 0; k < nA; k++) { const a = j * nA + k, b = j * nA + (k + 1) % nA; ix.push(a, b, a + nA, b, b + nA, a + nA) } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const m = new T.Mesh(g, peakMat); m.position.set(x, .35, z); m.castShadow = m.receiveShadow = true; m.scale.y = 1; sc.add(m); return { m, v: 1, to: 5 } });
  const flag = (c = '#e4472e') => { const g = new T.Group(), p = new T.Mesh(new T.CylinderGeometry(.05, .05, 2, 6), new T.MeshLambertMaterial({ color: '#3a2c2c' })); p.position.y = 1; const f = new T.Mesh(new T.PlaneGeometry(1.35, .75, 8, 1), new T.MeshLambertMaterial({ color: c, emissive: c, emissiveIntensity: .35, side: T.DoubleSide })); f.geometry.translate(.675, 0, 0); f.position.y = 1.6; g.add(p, f); g.userData.f = f; g.userData.b = f.geometry.attributes.position.array.slice(); sc.add(g); return g };
  const flags = [flag(), flag()]; flags[0].rotation.y = -VIEWS.fin * D2R; flags[1].rotation.y = -VIEWS.gym * D2R; flags[1].position.set(PK[0], H(PK[0], PK[1]) - .2, PK[1]);
  const RX = 72, RZ = 22, ridgeM = (() => { const g = new T.BufferGeometry(), ix = []; g.setAttribute('position', new T.Float32BufferAttribute(new Float32Array((RX + 1) * (RZ + 1) * 3), 3)); for (let j = 0; j < RZ; j++)for (let i = 0; i < RX; i++) { const a = j * (RX + 1) + i; ix.push(a, a + 1, a + RX + 1, a + 1, a + RX + 2, a + RX + 1) } g.setIndex(ix); const m = new T.Mesh(g, mGr(3.4)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; sc.add(m); return m })();
  let rid = { v: Array(8).fill(3), to: Array(8).fill(5) }; const ridPt = i => { const [x, z] = pol(VIEWS.body, 33, -4.9 + 9.8 * i / 7); return new T.Vector3(x, rid.v[i], z) };
  function buildRidge() { const a = ridgeM.geometry.attributes.position; for (let j = 0; j <= RZ; j++)for (let i = 0; i <= RX; i++) { const off = -14 + 28 * i / RX, u = Math.max(0, Math.min(7, (off + 4.9) / 9.8 * 7)), q = Math.min(6, Math.floor(u)), top = mix(rid.v[q], rid.v[q + 1], u - q) * (1 - .8 * sst(7, 14, Math.abs(off))), dz = (j / RZ - .5) * 2, k = 1 - Math.abs(dz), [x, z] = pol(VIEWS.body, 33 + dz * (dz < 0 ? 6.3 : 5), off), rn = ridge(off * .33 + 7, dz * 2.1) - .75, h = .2 + Math.max(0, top - .2) * k ** 1.12 * (1 + .38 * rn * Math.min(1, Math.abs(dz) * 4)) - (k === 0 ? 1 : 0); a.setXYZ(j * (RX + 1) + i, x, h, z) } a.needsUpdate = true; ridgeM.geometry.computeVertexNormals() }
  buildRidge();
  /* Bergtour */
  const keys = [[-20, 7.9], [24, 6.6], [-26, 5.2], [25, 3.8], [-26, 2.3], [0, .1]], camP = new T.Vector3(0, 3.3, 0), trail = []; {
    const base = Math.atan2(-PK[0], -PK[1]); const at = (deg, r) => { const a = base + deg * D2R, x = PK[0] + Math.sin(a) * r, z = PK[1] + Math.cos(a) * r; return new T.Vector3(x, H(x, z) + .14, z) };
    for (let i = 0; i < 5; i++)for (let k = 0; k < 26; k++) { const u = k / 26, e = u * u * (3 - 2 * u); trail.push(at(mix(keys[i][0], keys[i + 1][0], e), mix(keys[i][1], keys[i + 1][1], u))) } trail.push(at(...keys[5]))
  }
  const dots = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshBasicMaterial({ fog: false }), trail.length); sc.add(dots); dots.frustumCulled = false;
  const hiker = new T.Group(); hiker.add(new T.Mesh(merge([[box(.1, .36, .1), '#22384d', mx(-.08, .18, 0)], [box(.1, .36, .1), '#22384d', mx(.08, .18, 0)], [new T.CapsuleGeometry(.17, .22, 3, 8), '#e4572e', mx(0, .55, 0)], [box(.24, .34, .16), '#2b3f6b', mx(0, .58, -.19)], [new T.IcosahedronGeometry(.14, 1), '#f2bd94', mx(0, .92, 0)], [new T.ConeGeometry(.17, .14, 8), '#ffdf9b', mx(0, 1.06, 0)], [box(.03, .8, .03), '#5a3a28', mx(.27, .4, .08)]]), M.plain)); hiker.scale.setScalar(1.25); hiker.children[0].castShadow = true; sc.add(hiker); let hk = { v: 0, to: 0 };
  function paintTrail() { const c = new T.Color(); trail.forEach((p, i) => { const s = i / 26 <= hk.v + .01; dots.setMatrixAt(i, mx(p.x, p.y, p.z, 0, s ? .13 : .075)); dots.setColorAt(i, c.set(s ? '#ff7a2e' : '#f4f7fa')) }); dots.instanceMatrix.needsUpdate = true; if (dots.instanceColor) dots.instanceColor.needsUpdate = true } paintTrail();
  /* Dorf mit 31 Haeusern */
  const houses = []; let winM, winGlow; {
    const R = rng(8), walls = ['#d9b48c', '#c98d6c', '#e3cfae', '#b57c62', '#c9b2a4'], roofs = ['#7a403c', '#58405f', '#8a4e3a', '#4a5273']; const rows = [[25.3, 5], [28.6, 6], [32, 7], [35.8, 7], [39.6, 6]];
    const P1 = []; rows.forEach(([r, n]) => { for (let i = 0; i < n; i++) { const sp = .352 * r / n, off = (i - (n - 1) / 2) * sp + (R() - .5) * .45, rr = r + (R() - .5) * 1.5, [x, z] = pol(VIEWS.read, rr, off), s = Math.min(1, sp / 2.15) * (.74 + R() * .16); houses.push({ x, y: H(x, z), z, s, ry: -VIEWS.read * D2R + (R() - .5) * .45, lit: false }) } });
    const parts = [], f = []; houses.forEach(h => { const m = mx(h.x, h.y + .12, h.z, h.ry, h.s); for (const [g, c, q] of [...houseParts(walls[Math.floor(R() * 5)], roofs[Math.floor(R() * 4)]), ...winFrames]) parts.push([g, c, m.clone().multiply(q)]) });
    const v = new T.Mesh(merge(parts), M.obj); v.castShadow = v.receiveShadow = true; sc.add(v);
    winM = new T.InstancedMesh(box(.37, .35, .05), new T.MeshBasicMaterial({ fog: false }), 62); houses.forEach((h, i) => [-.55, .5].forEach((o, k) => winM.setMatrixAt(i * 2 + k, mx(h.x, h.y + .12, h.z, h.ry, h.s).multiply(mx(o, .62, .77))))); sc.add(winM);
    houses.forEach(h => { h.g = glow(...new T.Vector3(0, .8, 1.1).applyMatrix4(mx(h.x, h.y, h.z, h.ry, h.s)).toArray(), 2.3 * h.s); h.g.visible = false });
  }
  /* Ballon und Wunschwolken */
  const bal = new T.Group(); {
    const pr = [[.02, 2.3], [.55, 2.22], [1.1, 1.95], [1.55, 1.45], [1.78, .8], [1.76, .15], [1.5, -.55], [1.05, -1.2], [.62, -1.75], [.42, -2.05]].reverse().map(a => new T.Vector2(...a)); let g = new T.LatheGeometry(pr, 32); g = g.toNonIndexed(); const c = [], a = g.attributes.position, red = new T.Color('#dc452c'), cr = new T.Color('#ffe0a0'); for (let i = 0; i < a.count; i += 3) { const ang = Math.atan2(a.getX(i) + a.getX(i + 1) + a.getX(i + 2), a.getZ(i) + a.getZ(i + 1) + a.getZ(i + 2)), k = Math.floor((ang + Math.PI) / TAU * 8 + .001) % 2 ? red : cr; for (let j = 0; j < 3; j++)c.push(k.r, k.g, k.b) } g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    const e = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, emissive: '#ff8a3c', emissiveIntensity: 0 })); e.castShadow = true; const l = [[box(.66, .5, .66), '#8a5a34', mx(0, -3.2, 0)]]; for (const x of [-.28, .28]) for (const z of [-.28, .28]) l.push([box(.03, .95, .03), '#4a2a18', mx(x, -2.5, z)]); bal.add(e, new T.Mesh(merge(l), M.plain)); bal.userData.e = e; sc.add(bal)
  }
  const balP = { v: 2, to: 6 }, wishes = [0, 1, 2].map(() => { const g = clouds[3].geometry, im = new T.InstancedMesh(g, cloudMat, 11), R = rng(5); for (let k = 0; k < 11; k++) { const u = (k + .5) / 5.5 - 1, w = 1 - u * u, r = (.24 + .42 * w) * (.85 + R() * .35); im.setMatrixAt(k, mx(u * 1.35, r * .4 + R() * .3 * w - .45, 0, 0, [r * 1.1, r * .8, r])) } im.visible = false; im.rotation.y = -VIEWS.free * D2R; sc.add(im); return im });
  /* Voegel, Enten */
  const birdG = new T.BufferGeometry(); birdG.setAttribute('position', new T.Float32BufferAttribute([-.9, .25, .12, 0, 0, 0, 0, 0, .28, .9, .25, .12, 0, 0, .28, 0, 0, 0], 3)); const birds = Array.from({ length: 7 }, (_, i) => { const m = new T.Mesh(birdG.clone(), new T.MeshBasicMaterial({ color: '#24323f', side: T.DoubleSide })); m.userData = { a: i * 9 + (i > 3 ? 160 : 0), r: 40 + i * 2.5, y: 12 + (i % 3) * 1.2, v: 2.3 + (i % 2) * .3 }; m.scale.setScalar(.5); sc.add(m); return m });
  const duckG = merge([[new T.SphereGeometry(.2, 10, 8), '#6b4a34', mx(0, .08, 0, 0, [.8, .6, 1.3])], [new T.SphereGeometry(.1, 8, 6), '#1f6b4a', mx(0, .27, .2)], [new T.ConeGeometry(.04, .12, 6), '#f0a63a', mx(0, .25, .33, 0, 1, Math.PI / 2)]]); const ducks = Array.from({ length: 12 }, (_, i) => { const m = new T.Mesh(duckG, M.plain); m.userData = { d: i * 30 + 14, p: i * 1.7 }; sc.add(m); return m });
  /* Niederschlag */
  const mkPts = (n, rain) => { const R = rng(rain ? 5 : 6), p = [], s = [], e = []; for (let i = 0; i < n; i++) { const a = [(R() - .5) * 30, R() * 18, (R() - .5) * 30], q = R(); for (let k = 0; k < (rain ? 2 : 1); k++) { p.push(...a); s.push(q); e.push(k) } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('s', new T.Float32BufferAttribute(s, 1)); g.setAttribute('e', new T.Float32BufferAttribute(e, 1)); const u = { uT: U.uT, a: { value: 0 }, px: { value: 1 }, col: { value: new T.Color('#fff') }, leaf: { value: 0 } }; const m = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, vertexShader: rain ? `attribute float s,e;uniform float uT;varying float o;void main(){vec3 p=position;p.y=mod(p.y-uT*(15.+s*6.)+200.,18.)-3.;p.x+=e*.07;p.y+=e*(.42+s*.4);vec4 v=modelViewMatrix*vec4(p,1.);o=(.35+s*.5)*smoothstep(1.,4.,-v.z);gl_Position=projectionMatrix*v;}` : `attribute float s;uniform float uT,px;varying float o;varying float q;void main(){vec3 p=position;p.y=mod(p.y-uT*(.9+s*.8)+200.,18.)-3.;p.x+=sin(uT*.6+s*40.)*.7;p.z+=cos(uT*.5+s*70.)*.5;vec4 v=modelViewMatrix*vec4(p,1.);o=smoothstep(1.2,3.,-v.z);q=s;gl_PointSize=px*(34.+s*36.)/max(1.2,-v.z);gl_Position=projectionMatrix*v;}`, fragmentShader: rain ? `varying float o;uniform float a;uniform vec3 col;void main(){gl_FragColor=vec4(col,o*a*.55);}` : `varying float o,q;uniform float a,leaf;uniform vec3 col;void main(){if(q>a)discard;float d=length(gl_PointCoord-.5);float k=leaf>.5?step(length((gl_PointCoord-.5)*vec2(1.,2.)),.4):smoothstep(.5,.15,d);gl_FragColor=vec4(leaf>.5?mix(col,vec3(.75,.2,.05),q):col,o*k*.9);if(gl_FragColor.a<.02)discard;}` }); const o = rain ? new T.LineSegments(g, m) : new T.Points(g, m); o.layers.set(1); o.frustumCulled = false; o.visible = false; o.position.y = 1; sc.add(o); return o };
  const snow = mkPts(1500, false), rain = mkPts(1100, true);

  /* ---- Licht nach Sonnenhoehe und Wetter ---- */
  const C = h => new T.Color(h), KF = [[-14, ['#25506c', '#12304c', '#071424'], '#a9c6f5', 1.15, '#4d7299', 1.25, '#1b3c56', '#0d3048'], [-5, ['#e79a80', '#8a6b9b', '#2b3263'], '#ffad8c', 1.0, '#9583ad', 1.7, '#9c7a96', '#33406a'], [4, ['#ffc594', '#ecb0a4', '#6d93c6'], '#ffbf80', 3.0, '#b9b3cc', 1.9, '#e5bfae', '#4a7592'], [11, ['#ffe9c2', '#aed6ea', '#4b9bd4'], '#ffe2b4', 3.4, '#cad9ea', 2.1, '#d3e0e4', '#25708f'], [22, ['#f6f1da', '#a3d8ee', '#3a95d3'], '#fff0d2', 3.5, '#cfe4f0', 2.1, '#c4e1ea', '#1f7796']].map(k => [k[0], k[1].map(C), C(k[2]), k[3], C(k[4]), k[5], C(k[6]), C(k[7])]);
  const GR = [[-14, ['#22374a', '#182a3b', '#0e1b29'], '#243a4d'], [4, ['#a9b4bd', '#8796a3', '#66778a'], '#9aa7b1'], [20, ['#cdd6dc', '#a9b6c1', '#7f91a0'], '#bcc8d0']].map(k => [k[0], k[1].map(C), C(k[2])]);
  const pick = (K, e) => { let i = 0; while (i < K.length - 2 && e > K[i + 1][0]) i++; return [K[i], K[i + 1], Math.max(0, Math.min(1, (e - K[i][0]) / (K[i + 1][0] - K[i][0])))] };
  const env = { elev: 15, cloud: .2, snow: 0, rain: 0, ground: 1, wind: 1, storm: 0, season: 'winter' }, cur = { ...env };
  const SEA = { winter: ['#8f9a68', '#5fa23c', '#86b84a', 0, 5.2], fruehling: ['#79b455', '#8ccf5c', '#f2a9c4', 1, 6.2], sommer: ['#7bb04a', '#4f9a3c', '#82b548', 1, 7.4], herbst: ['#a59445', '#d9782a', '#c9481f', 1, 6] }, seaC = { g: C(SEA.winter[0]), a: C(SEA.winter[1]), b: C(SEA.winter[2]), l: 0, n: 5.2 };
  let lastSh = -99, shT = 0, needSh = true; const tmp = new T.Color(), tmp2 = new T.Color();
  let flash = 0, nextFlash = 4;
  function light(head) {
    const e = cur.elev, [a, b, t] = pick(KF, e), [ga, gb, gt] = pick(GR, e), o = sst(.45, 1, cur.cloud);['c0', 'c1', 'c2'].forEach((k, i) => SU[k].value.copy(a[1][i]).lerp(b[1][i], t).lerp(tmp.copy(ga[1][i]).lerp(gb[1][i], gt), o));
    sc.fog.color.copy(a[6]).lerp(b[6], t).lerp(tmp.copy(ga[2]).lerp(gb[2], gt), o); sun.color.copy(a[2]).lerp(b[2], t).lerp(tmp.set('#dfe8f2'), o * .7); sun.intensity = mix(a[3], b[3], t) * (1 - .2 * cur.ground) * (1 - .72 * o) * (1 - .45 * sst(1.5, 0, Math.abs(e + 1.5))); hemi.color.copy(a[4]).lerp(b[4], t).lerp(tmp.set('#c3ced8').multiplyScalar(e < -3 ? .45 : 1), o * .7); hemi.intensity = mix(a[5], b[5], t) * (1 + .25 * o) + flash * 2; hemi.groundColor.copy(hemi.color).multiplyScalar(.42).lerp(tmp.set('#dfe8f2').multiplyScalar(.4), cur.ground * .5);
    WU2.uDeep.value.copy(a[7]).lerp(b[7], t).lerp(tmp.set(e < -3 ? '#122838' : '#4a6674'), o * .8); WU2.uLum.value = e < -4 ? .25 : e < 4 ? .6 : 1;
    const night = sst(-3, -10, e); SU.star.value = night * (1 - o); SU.moonA.value = sst(-4, -9, e) * (1 - o * .95); SU.sunA.value = sst(-5, 0, e) * (1 - o); SU.sunC.value.set('#ffb070').lerp(tmp.set('#fff0c0'), sst(2, 16, e)); SU.flash.value = flash;
    const vh = head * D2R, sa = vh + 9.0 * D2R, se = (e < 0 ? 5 + e * .9 : 5 + Math.min(e, 40) * .36) * D2R; SU.sunD.value.set(Math.sin(sa) * Math.cos(se), Math.sin(se), -Math.cos(sa) * Math.cos(se)); const ma = vh + 7.5 * D2R, me = 13.5 * D2R; SU.moonD.value.set(Math.sin(ma) * Math.cos(me), Math.sin(me), -Math.cos(ma) * Math.cos(me));
    const la = vh + 118 * D2R, le = (e < -3 ? 34 : Math.max(13, Math.min(46, 11 + e * 1.1))) * D2R, [cx, cz] = pol(head, 33); sun.target.position.set(cx, 0, cz); sun.position.set(cx + Math.sin(la) * Math.cos(le) * 70, Math.sin(le) * 70, cz - Math.cos(la) * Math.cos(le) * 70);
    const dark = 1 - sst(-2, 9, e) * (1 - o * .6), gl = .25 + .75 * dark; lamp.color.set('#6b6a5c').lerp(tmp.set('#ffcf74'), .35 + .65 * dark); hutGlow.forEach(g => g.material.opacity = .55 * dark ** 1.5); houses.forEach(h => h.g.material.opacity = .15 + .5 * dark ** 1.5); cloudMat.color.copy(SU.c0.value).lerp(tmp.set('#ffffff'), .65 * (1 - night)).multiplyScalar(1 - .35 * o); cloudMat.emissive.copy(SU.c1.value); cloudMat.emissive.lerp(tmp.set('#ffffff'), .5 * (1 - night) * (1 - o)); cloudMat.emissiveIntensity = mix(.1, .72 - .4 * o, 1 - night);
    bal.userData.e.material.emissiveIntensity = .05 + .5 * dark ** 2; smoke.forEach(s => s.material.color.copy(hemi.color)); birds.forEach(b => b.visible = e > -2 && cur.rain < .3 && cur.snow < .3);
  }
  const WU2 = water.material.uniforms;
  /* ---- Kamera, Blick, Beschriftungen ---- */
  let head = 0, from = 0, to = 0, tw = 1, view = 'home', lift = 0, pitch = -3, pv = 0; const PV = { home: -2.6, gym: 2.6, free: 1.6, read: .6 }; const labels = [];
  const ease = t => t < .5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  function size() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight, d = Math.min(devicePixelRatio || 1, q.dpr); ren.setPixelRatio(d); ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); water.getRenderTarget().setSize(Math.round(w * d * .5), Math.round(h * d * .5)); snow.material.uniforms.px.value = d * h / 844 }
  const q = { dpr: 2 }; size(); addEventListener('resize', () => { size(); frame(true) });
  const v3 = new T.Vector3();
  function project() { const w = canvas.clientWidth, h = canvas.clientHeight, vis = tw >= 1 ? 1 : 0; for (const l of labels) { const on = l.view === view; if (!on) { l.el.style.opacity = 0; l.el.style.visibility = 'hidden'; continue } v3.copy(l.pos()).project(cam); l.el.style.visibility = 'visible'; l.el.style.opacity = vis * (1 - lift); l.el.style.transform = `translate(${((v3.x * .5 + .5) * w + (l.dx || 0)).toFixed(1)}px,${((.5 - v3.y * .5) * h + (l.dy || 0)).toFixed(1)}px) translate(-50%,-50%)` } }
  const damp = (o, dt, k = 3) => { const d = o.to - o.v; if (Math.abs(d) < .002) { if (o.v !== o.to) { o.v = o.to; return true } return false } o.v += d * Math.min(1, dt * k); return true };
  function step(dt) {
    if (!calm.matches) U.uT.value += dt; const t = U.uT.value, f = calm.matches ? 1 : Math.min(1, dt * 1.8); let ch = false;
    for (const k of ['elev', 'cloud', 'snow', 'rain', 'ground', 'wind']) { const d = env[k] - cur[k]; if (Math.abs(d) > .001) { cur[k] += env.fast ? d * Math.min(1, dt * 12) : d * f } } if (Math.abs(cur.elev - lastSh) > 1.2) { needSh = true; lastSh = cur.elev }
    const S = SEA[env.season]; seaC.g.lerp(tmp2.set(S[0]), f); seaC.a.lerp(tmp2.set(S[1]), f); seaC.b.lerp(tmp2.set(S[2]), f); seaC.l += (S[3] * (1 - sst(.5, 1, env.ground) * (env.season === 'winter' ? 1 : 0)) - seaC.l) * f; seaC.n += (S[4] - seaC.n) * f; U.uGrass.value.copy(seaC.g); U.uLeafA.value.copy(seaC.a); U.uLeafB.value.copy(seaC.b); U.uLeaf.value = Math.max(.001, seaC.l); U.uLine.value = seaC.n; U.uSnow.value = cur.ground; U.uWind.value = cur.wind; if (Math.abs(S[3] - seaC.l) > .05) needSh = true;
    pv += ((PV[view] || 0) - pv) * Math.min(1, dt * 2.2); if (tw < 1) { tw = Math.min(1, tw + dt / 1.9); head = from + (to - from) * ease(tw); needSh = true } if (env.storm && !calm.matches) { nextFlash -= dt; if (nextFlash < 0) { flash = .55; nextFlash = 7 + Math.random() * 9 } } flash = Math.max(0, flash - dt * .9);
    light(head); WU2.uT.value = t; WU2.uRain.value = cur.rain; WU2.uW.value = .5 + cur.wind * .5;
    const sway = calm.matches ? 0 : 1; cam.position.set(Math.sin(t * .11) * .35 * sway, 3.3 + Math.sin(t * .17) * .06 * sway + Math.sin(ease(tw) * Math.PI) * .9 * (tw < 1), Math.cos(t * .09) * .3 * sway); cam.rotation.set((pitch + pv + lift * -9) * D2R, -head * D2R - Math.sin(t * .11) * .012 * sway, 0);
    boat.position.y = -.03 + Math.sin(t * 1.1) * .035; boat.rotation.x = Math.sin(t * .9) * .05; boat.rotation.z = Math.cos(t * .7) * .025;
    clouds.forEach((c, i) => { const u = c.userData, on = i < 5 + cur.cloud * 42 ? 1 : 0; u.k += (on - u.k) * f; c.visible = u.k > .02; const [x, z] = pol(u.a + t * u.v, u.r); c.position.set(x, u.y * (1 + .05 * cur.cloud), z); c.rotation.y = -(u.a + t * u.v) * D2R; c.scale.setScalar(u.s * u.k * (.85 + .7 * cur.cloud)) });
    smoke.forEach((m, i) => { const a = (t * .13 + i / 9) % 1; m.position.set(hx + .5 + a * 1.1 + Math.sin(a * 7 + i) * .12, 3 + a * 3, hz - .45); m.scale.setScalar(.35 + a * 1.3); m.material.opacity = .34 * sst(0, .15, a) * (1 - a) });
    birds.forEach((b, i) => { const u = b.userData, a = u.a - t * u.v, [x, z] = pol(a, u.r); b.position.set(x, u.y + Math.sin(t * .6 + i) * .6, z); b.rotation.y = -a * D2R + Math.PI / 2; const p = b.geometry.attributes.position, w = Math.sin(t * 6 + i * 2) * .5; p.setY(0, w); p.setY(3, w); p.needsUpdate = true });
    ducks.forEach(d => { const u = d.userData, a = u.d + Math.sin(t * .05 + u.p) * 5, r = 16.5 + Math.sin(t * .07 + u.p * 2) * 1.4, [x, z] = pol(a, r); d.position.set(x, Math.sin(t * 1.4 + u.p) * .015, z); d.rotation.y = -a * D2R + (Math.cos(t * .05 + u.p) > 0 ? Math.PI / 2 : -Math.PI / 2) });
    const leafFall = env.season === 'herbst' && cur.rain < .1 && cur.snow < .1; snow.visible = cur.snow > .02 || leafFall; snow.material.uniforms.a.value = leafFall ? .05 : cur.snow; snow.material.uniforms.leaf.value = leafFall ? 1 : 0; snow.material.uniforms.col.value.set(leafFall ? '#e08a2e' : cur.elev < -4 ? '#b9cbe0' : '#ffffff'); rain.visible = cur.rain > .02; rain.material.uniforms.a.value = cur.rain * (cur.elev < -4 ? .6 : 1);
    fins.forEach(o => { if (damp(o, dt)) { o.m.scale.y = Math.max(.15, o.v); needSh = true } }); const r = fins[2].m.position; flags[0].position.set(r.x, .3 + Math.max(.15, fins[2].v) * .98, r.z); flags.forEach((g, k) => { const a = g.userData.f.geometry.attributes.position, b = g.userData.b; for (let i = 0; i < a.count; i++) { const x = b[i * 3]; a.setZ(i, Math.sin(x * 4 - t * 5 + k) * .13 * x); a.setY(i, b[i * 3 + 1] * (1 - x * .25)) } a.needsUpdate = true });
    let rc = false; rid.v.forEach((v, i) => { const d = rid.to[i] - v; if (Math.abs(d) > .004) { rid.v[i] += d * Math.min(1, dt * 3); rc = true } }); if (rc) { buildRidge(); needSh = true }
    if (Math.abs(hk.to - hk.v) > .004) { hk.v += Math.sign(hk.to - hk.v) * Math.min(Math.abs(hk.to - hk.v), dt * .45); paintTrail() } const ti = Math.min(trail.length - 1, hk.v * 26), i0 = Math.floor(ti), i1 = Math.min(trail.length - 1, i0 + 1); hiker.position.lerpVectors(trail[i0], trail[i1], ti - i0); hiker.position.y += Math.abs(hk.to - hk.v) > .004 ? Math.abs(Math.sin(t * 9)) * .1 : 0; hiker.rotation.y = -VIEWS.gym * D2R + .5;
    damp(balP, dt, 1.2); { const [x, z] = pol(VIEWS.free, 25, -2.35 + Math.sin(t * .23) * .25); bal.position.set(x, balP.v + Math.sin(t * .6) * .16, z); bal.rotation.y = t * .06 }
    if (needSh && (tw >= 1 || (shT = (shT + 1) % 5) === 0)) { ren.shadowMap.needsUpdate = true; needSh = false }
  }
  let last = 0, slow = 0, n = 0, run = true; function frame(force) { step(typeof force === 'number' ? force : 0); ren.render(sc, cam); project() }
  function loop(ts) { if (!run) return; requestAnimationFrame(loop); const dt = (ts - last) / 1000; if (tw >= 1 && !env.fast && dt < .030) return; last = ts; frame(Math.min(.1, dt)); if (dt < .5 && ++n > 30) { slow = slow * .95 + dt * .05; if (n > 90 && slow > .046 && q.dpr > 1) { q.dpr = Math.max(1, q.dpr - .5); size(); n = 0; slow = 0 } } }
  document.addEventListener('visibilitychange', () => { const v = !document.hidden; if (v && !run) { run = true; last = performance.now(); requestAnimationFrame(loop) } else run = v });
  cam.updateMatrixWorld();
  return {
    env, cur, start() { Object.assign(cur, env); last = performance.now(); requestAnimationFrame(loop) }, frame, size, q,
    settle() { Object.assign(cur, env); for (let i = 0; i < 60; i++)step(.1) },
    go(v, jump) { view = v; from = ((head % 360) + 360) % 360; head = from; let d = ((VIEWS[v] - from + 540) % 360) - 180; to = from + d; tw = jump || calm.matches || Math.abs(d) < .01 ? 1 : 0; if (tw === 1) head = to; needSh = true },
    lift(x) { lift = x }, pitch(x) { pitch = x }, offset(f) { const w = canvas.clientWidth, h = canvas.clientHeight; if (f) cam.setViewOffset(w, h, w * f, 0, w, h); else cam.clearViewOffset() }, label(viewId, el, pos, dx, dy) { const l = { view: viewId, el, pos, dx, dy }; labels.push(l); labelRoot.append(el); return l }, clearLabels(v) { for (let i = labels.length - 1; i >= 0; i--)if (labels[i].view === v) { labels[i].el.remove(); labels.splice(i, 1) } },
    fin(vals) { const m = Math.max(...vals, 1); fins.forEach((o, i) => o.to = Math.max(.25, vals[i] / m * 10)) }, finPos: i => () => new T.Vector3(fins[i].m.position.x, .35 + fins[i].m.scale.y, fins[i].m.position.z),
    body(vals) { const lo = Math.min(...vals), hi = Math.max(...vals), s = Math.max(.8, hi - lo); rid.to = vals.map(v => 2.5 + (v - lo) / s * 4.3 * Math.min(1, (hi - lo) / .4 + .15)) }, bodyPos: i => () => ridPt(i),
    gym(p) { hk.to = p }, gymJump(p) { hk.v = hk.to = p; paintTrail() }, gymPos: i => () => trail[Math.min(trail.length - 1, i * 26)],
    read(lit) { const a = C('#2a2f48'), b = C('#ffd27a'); houses.forEach((h, i) => { h.lit = !!lit[i]; winM.setColorAt(i * 2, h.lit ? b : a); winM.setColorAt(i * 2 + 1, h.lit ? b : a); h.g.visible = h.lit }); winM.instanceColor.needsUpdate = true }, housePos: i => () => new T.Vector3(houses[i].x, houses[i].y + 2.4 * houses[i].s, houses[i].z),
    balloon(v, max) { balP.to = 4.2 + Math.max(0, Math.min(1, v / max)) * 6.4 }, wish(list, max) { wishes.forEach((w, i) => { const d = list[i]; w.visible = !!d; if (d) { const [x, z] = pol(VIEWS.free, 25, 2.55); w.position.set(x, 4.2 + Math.min(1, d / max) * 6.4, z) } }) }, wishPos: i => () => wishes[i].position,
    info: () => ren.info.render
  };
}
