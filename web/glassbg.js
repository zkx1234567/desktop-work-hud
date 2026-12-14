/* 竖条玻璃背景（移植自拜仁壁纸的 fluted glass）：
   pass 1 把缓慢漂移的光场画进 192×108 的小纹理；pass 2 每根竖条玻璃放大采样它背后的一窄条光，
   加左棱高光、缎面反光、右侧暗边、磨砂颗粒，以及鼠标在玻璃后面的光。原生 WebGL，无依赖。 */
(() => {
'use strict';
const cv = document.getElementById('glassbg');
const gl = cv && cv.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: 'low-power' });
if (!gl) { window.GlassBG = { set() {} }; return; }
gl.getExtension('OES_texture_half_float'); gl.getExtension('OES_texture_half_float_linear');

const VS = `attribute vec2 p; void main(){ gl_Position = vec4(p, 0., 1.); }`;
const FIELD = `precision mediump float;
uniform vec2 uRes, uMouse; uniform float uGlow, uT, uS, uLight; uniform vec3 uA, uB, uC, uD;
vec3 blob(vec2 uv, vec2 c, vec2 r, vec3 col){ vec2 d = (uv - c) / r; return col * exp(-dot(d, d)); }
void main(){
  vec2 uv = gl_FragCoord.xy / vec2(192., 108.), q = uv * uRes; float t = uT;
  vec3 dark0 = vec3(.035, .045, .07), dark1 = vec3(.075, .09, .135);
  vec3 lite0 = vec3(.80, .83, .88), lite1 = vec3(.93, .94, .96);
  vec3 c = mix(mix(dark0, dark1, smoothstep(0., 1., uv.y * .7 + uv.x * .3)), mix(lite0, lite1, smoothstep(0., 1., uv.y * .6 + uv.x * .4)), uLight);
  float k = mix(1., .55, uLight);
  c += k * blob(uv, vec2(.80 + .06 * sin(t * .07), .84 + .05 * cos(t * .05)), vec2(.44, .38), uA * .34);
  c += k * blob(uv, vec2(.14 + .05 * cos(t * .06), .18 + .06 * sin(t * .08)), vec2(.40, .44), uB * .20);
  c += k * blob(uv, vec2(.97, .20 + .05 * sin(t * .045)), vec2(.30, .30), uC * .22);
  c += k * blob(uv, vec2(.46 + .08 * sin(t * .03), .52 + .06 * cos(t * .04)), vec2(.36, .30), uD * .10);
  vec2 d = (q - uMouse) / (230. * uS);
  c += mix(vec3(.55, .65, 1.), uA, .5) * uGlow * mix(.36, .22, uLight) * exp(-dot(d, d) * 1.8);
  gl_FragColor = vec4(c, 1.);
}`;
const FLUTE = `precision mediump float;
uniform vec2 uRes, uMouse; uniform float uGlow, uT, uS, uLight, uW; uniform sampler2D uField;
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 p = gl_FragCoord.xy;
  float W = uW * uS, fx = p.x / W, id = floor(fx), u = fract(fx);
  float n1 = hash(floor(p)), n2 = hash(floor(p / 3.) + 17.), fr = n1 * .55 + n2 * .45;
  vec2 jit = (vec2(n1, hash(floor(p) + 7.3)) - .5) * 12. * uS;
  vec3 col = texture2D(uField, (vec2((id + .5 + (u - .5) * .36) * W, p.y + (u - .5) * 18. * uS) + jit) / uRes).rgb;
  float rimL = smoothstep(.1, 0., u), darkR = smoothstep(.6, 1., u), sheen = exp(-pow((u - .26) / .13, 2.));
  col *= mix(1., mix(.62, .86, uLight), darkR) * (.94 + .12 * sheen);
  vec2 dm = (p - uMouse) / (190. * uS); float near = uGlow * exp(-dot(dm, dm) * 1.4);
  col += vec3(.034, .036, .045) * (.5 + fr) * (1. - uLight * .5);
  col += vec3(.75, .82, 1.) * near * .07 * fr;
  col += (fr - .5) * .03;
  col += vec3(.85, .9, 1.) * (rimL * (.035 + .38 * near) + sheen * (.02 + .12 * near)) * (1. - uLight * .4);
  col += vec3(.6, .7, 1.) * smoothstep(.985, 1., u) * .45 * near;
  col += (hash(p + fract(uT * 7.)) - .5) * .018;
  gl_FragColor = vec4(col, 1.);
}`;
function prog(fs) {
  const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
  const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs));
  gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
  const U = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); U[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, U };
}
const PF = prog(FIELD), PG = prog(FLUTE);
const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
// 小光场纹理
const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
const hf = gl.getExtension('OES_texture_half_float');
gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 192, 108, 0, gl.RGBA, hf ? hf.HALF_FLOAT_OES : gl.UNSIGNED_BYTE, null);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
gl.bindFramebuffer(gl.FRAMEBUFFER, null);

const ST = { light: 0, lightT: 0, A: [.48, .64, 1], B: [.10, .76, .61], C: [.85, .47, .34], D: [.38, .55, 1], W: 66, fps: 30, mx: -9999, my: -9999, tx: -9999, ty: -9999, g: 0, inside: false, lastMove: -9, t0: performance.now(), last: 0 };
let pr = 1, scale = 1;
function resize() {
  pr = Math.min(devicePixelRatio || 1, 1.25);
  cv.width = Math.round(innerWidth * pr); cv.height = Math.round(innerHeight * pr);
  scale = Math.min(innerWidth / 1920, innerHeight / 1080) * pr;
}
addEventListener('resize', resize); resize();
addEventListener('mousemove', e => { ST.tx = e.clientX * pr; ST.ty = (innerHeight - e.clientY) * pr; ST.inside = true; ST.lastMove = (performance.now() - ST.t0) / 1000; });
document.addEventListener('mouseleave', () => { ST.inside = false; });

function frame(now) {
  requestAnimationFrame(frame);
  if (now - ST.last < 1000 / ST.fps - 1) return;
  const dt = Math.min(.1, (now - (ST.last || now)) / 1000); ST.last = now;
  const t = (now - ST.t0) / 1000;
  const k = 1 - Math.exp(-dt * 10);
  if (ST.g < .01) { ST.mx = ST.tx; ST.my = ST.ty; } else { ST.mx += (ST.tx - ST.mx) * k; ST.my += (ST.ty - ST.my) * k; }
  const want = !ST.inside ? 0 : t - ST.lastMove < .6 ? 1 : .3;
  ST.g += (want - ST.g) * (1 - Math.exp(-dt * (want > ST.g ? 7 : 1.4)));
  ST.light += (ST.lightT - ST.light) * (1 - Math.exp(-dt * 3));
  // pass 1：光场
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, 192, 108); gl.useProgram(PF.p);
  const set = (P, f) => { const U = P.U;
    gl.uniform2f(U.uRes, cv.width, cv.height); gl.uniform2f(U.uMouse, ST.mx, ST.my);
    gl.uniform1f(U.uGlow, ST.g); gl.uniform1f(U.uT, t); gl.uniform1f(U.uS, scale); gl.uniform1f(U.uLight, ST.light); f && f(U); };
  set(PF, U => { gl.uniform3fv(U.uA, ST.A); gl.uniform3fv(U.uB, ST.B); gl.uniform3fv(U.uC, ST.C); gl.uniform3fv(U.uD, ST.D); });
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  // pass 2：竖条玻璃
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); gl.useProgram(PG.p);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
  set(PG, U => { gl.uniform1i(U.uField, 0); gl.uniform1f(U.uW, ST.W); });
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
requestAnimationFrame(frame);

window.GlassBG = {
  set(o) {
    if ('light' in o) { ST.lightT = o.light ? 1 : 0; if (o.instant) ST.light = ST.lightT; }
    if (o.accent) ST.A = o.accent;
    if (o.flute) ST.W = o.flute;
    if (o.fps) ST.fps = o.fps;
    cv.style.display = o.hidden ? 'none' : '';
  },
};
})();
