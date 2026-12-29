// The impression: 8 pigments over washi, mixed by Kubelka-Munk at full resolution
layout(location = 0) out vec4 o;
uniform sampler2D uD0, uD1, uDM, uCut, uLines, uPaperTex, uSeal;
uniform vec4 uRect;       // picture in page pixels: x, y, w, h
uniform vec2 uPage;
uniform vec4 uSealRect;
uniform vec3 uKs[8], uSs[8], uPaperCol;
uniform float uWorld;     // drawing scale: page pixels per reference pixel
uniform vec4 uShow;       // debugging: lines only, wash only
uniform vec3 uFade, uLens, uLooks;

vec3 km(vec4 a, vec4 b, vec3 Rg) {
  vec3 K = vec3(1e-5), S = vec3(1e-5);
  for (int i = 0; i < 4; i++) { K += a[i] * uKs[i] + b[i] * uKs[i + 4]; S += a[i] * uSs[i] + b[i] * uSs[i + 4]; }
  vec3 x = 1. + K / S, y = sqrt(x * x - 1.), bs = clamp(y * S, 1e-5, 12.), e = exp(-2. * bs), c = y * (1. + e) / (1. - e);
  return clamp((1. - Rg * (x - c)) / (x - Rg + c), 0., 1.);
}
vec3 srgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-6), vec3(1. / 2.4)) - .055, step(.0031308, c)); }

float regionAt(vec2 uv) {
  float g = idAt(uv);
  if (g == SKY) { if (uv.y < HORIZON) return SEA; if (length((uv - uDisc.xy) * vec2(ASPECT, 1.)) < uDisc.z) return DISC; }
  return g;
}
bool same(float a, float b) { return abs(a - b) < .5 || (a >= SEA - .5 && b >= SEA - .5); }

// washes are softer than the print; borders between plates are not: read only texels of this pixel's own plate
void washes(vec2 uv, out vec4 a, out vec4 b, out vec4 m) {
  vec2 size = vec2(textureSize(uD0, 0)), t = uv * size - .5; ivec2 i = ivec2(floor(t)); vec2 f = fract(t);
  vec2 px = .25 / uRect.zw;
  vec4 r = vec4(regionAt(uv + px * vec2(-1, -1)), regionAt(uv + px * vec2(1, -1)), regionAt(uv + px * vec2(-1, 1)), regionAt(uv + px * vec2(1, 1)));
  vec4 w[4]; vec4 total = vec4(1e-5); vec4 A[4], B[4], M[4];
  for (int k = 0; k < 4; k++) {
    ivec2 o2 = ivec2(k & 1, k >> 1), q = clamp(i + o2, ivec2(0), ivec2(size) - 1);
    A[k] = texelFetch(uD0, q, 0); B[k] = texelFetch(uD1, q, 0); M[k] = texelFetch(uDM, q, 0);
    float id = floor(M[k].x * 16. + .1), bw = (k % 2 == 0 ? 1. - f.x : f.x) * (k < 2 ? 1. - f.y : f.y) + .004;
    for (int s = 0; s < 4; s++) { w[k][s] = bw * (same(r[s], id) ? 1. : .0004); total[s] += w[k][s]; }
  }
  a = b = m = vec4(0.);
  for (int k = 0; k < 4; k++) { float g = dot(w[k] / total, vec4(.25)); a += A[k] * g; b += B[k] * g; m += M[k] * g; }
}

void main() {
  vec2 page = uLens.xy + gl_FragCoord.xy * uLens.z, uv = (page - uRect.xy) / uRect.zw;
  vec4 pap = texture(uPaperTex, page / uPage);
  float shade = .93 + .13 * pap.r - pap.g * .055;
  float vign = length((page / uPage - .5) * vec2(1., .9));
  vec3 Rg = uPaperCol * shade * (1. - .10 * smoothstep(.45, .85, vign)) * mix(vec3(1.), vec3(1.0, .985, .95), pap.g);
  vec3 col;
  // the block's edge is cut by hand and prints a little unevenly
  vec2 e = min(uv, 1. - uv) * uRect.zw / uWorld;
  float edgeN = (texture(uNoise, page / uPage.y * 2.7).r - .5) * 3.2 + (pap.r - .5) * 1.6;
  float in_ = smoothstep(-.6, .7, min(e.x, e.y) + edgeN);
  vec4 a = vec4(0.), b = vec4(0.);
  float damp = 0.;
  if (in_ > 0.) {
    // barely perceptible drift: the near ground slides a little against the far
    vec2 suv = clamp(uv + uDrift * vec2(max(HORIZON - uv.y, 0.) , 0.), vec2(.0005), vec2(.9995));
    vec4 m; vec2 mis = vec2(1.1, -.8) * uWorld / uRect.zw;       // colour blocks sit a hair off the key block
    washes(suv + mis + (pap.r - .5) * .7 * uWorld / uRect.zw, a, b, m);
    damp = max(m.y, m.z * .35);
    vec4 cut = texture(uCut, suv), key = texture(uLines, suv);
    float g = regionAt(suv);
    // bare paper: the knife leaves it, a trace of the wash stains it
    if (g >= SEA - .5 || g == SKY) { float left = 1. - cut.g * .90; a *= left; b *= left; }
    // haze thins the far plates
    float veil = 1. - cut.a * .78; a *= veil; b *= veil;
    // how the block meets the paper
    float load = dot(a, vec4(1.)) + dot(b, vec4(1.));
    float press = 1. + (.5 - pap.r) * (.26 + .62 * smoothstep(1.3, 2.8, load)) - pap.b * .085 - pap.a * .24 * smoothstep(1.8, .3, load) - pap.g * .16;
    a *= press; b *= press * mix(1., 1.06, pap.r);
    // where two blocks do not quite meet, the paper shows
    float gap = 1. - key.b * .88 * smoothstep(9., 16., uIntro); a *= gap; b *= gap;
    // key block
    float when = 1.4 + key.g * 8.4;
    float ink = key.r * smoothstep(when, when + .7, uIntro) * (1. - cut.a * .6);
    ink = max(ink, cut.r) * (.86 + .3 * (.5 - pap.r) - pap.a * .35);
    Mix k = blend(paint(ROCK), Mix(vec4(1.1, .1, .0, .0), vec4(.0, 1.7, .0, .25)), .55);
    if (uShow.x > 0.) { a = b = vec4(0.); }
    if (uShow.y > 0.) ink = 0.;
    // other ways of looking, each arriving behind a wet front
    float wet = uv.x * .62 + (1. - uv.y) * .2 + (texture(uNoise, uv * vec2(.9, .6)).r - .5) * .55 + (texture(uNoise, uv * 4.).r - .5) * .10, front = uLooks.z * 1.5 - .3;
    int look = int(front > wet ? uLooks.y : uLooks.x);
    if (uLooks.z < 1.) damp = max(damp, smoothstep(.10, 0., abs(front - wet)) * .8);
    if (look == 1) { a = b = vec4(0.); }
    else if (look == 2) ink = 0.;
    else if (look == 3) {
      vec2 n = texture(uG, suv).xy * 2. - 1.; float lit = dot(vec3(n, sqrt(max(0., 1. - dot(n, n)))), normalize(vec3(-.6, .55, .6)));
      a = vec4(.06, 0., 0., 0.); b = g > 0. && g < 8.5 ? vec4(.25, .06 + 1.3 * smoothstep(.95, .0, lit) * (g < 2.5 ? .35 : 1.), 0., 0.) : vec4(uv.y < HORIZON ? .22 : .03, 0., 0., 0.); ink *= .35;
    } else if (look == 4) {
      // each strip stands where its colour is most at home: moss, Prussian blue, gold, salmon, grey, sumi, indigo, violet
      const int HOME[8] = int[8](6, 1, 3, 2, 4, 5, 0, 7); const float LOAD[8] = float[8](1.2, 1.2, 2.4, 1.9, 1., 1.6, 1.3, 1.1);
      float strip = uv.x * 8.; int which = HOME[int(min(strip, 7.))]; ink = 0.;
      float joint = smoothstep(0., .045, min(fract(strip), 1. - fract(strip)) + (pap.r - .5) * .03);
      for (int i = 0; i < 4; i++) { a[i] *= i == which ? LOAD[i] * joint : 0.; b[i] *= i + 4 == which ? LOAD[i + 4] * joint : 0.; }
    }
    a = mix(a, max(a, k.a), ink); b = mix(b, max(b, k.b), ink);
    a *= in_; b *= in_;
  }
  float blank = 1. - smoothstep(1.5, 9., uIntro);
  damp = max(damp * in_, blank * .5 * smoothstep(.36, .62, texture(uNoise, page / uPage.y * .9).r + in_ * .12));
  Rg *= mix(vec3(1.), vec3(.93, .925, .915), smoothstep(.05, .7, damp));
  col = km(a, b, Rg);
  // seal and title, pressed last
  vec2 s = (page - uSealRect.xy) / uSealRect.zw;
  if (all(greaterThan(s, vec2(0.))) && all(lessThan(s, vec2(1.)))) {
    vec4 t = texture(uSeal, s);
    float on = smoothstep(36., 37.4, uIntro + (pap.r - .5) * 1.4 - (1. - s.y) * .6);
    float skip = 1. - smoothstep(.62, .85, pap.r + pap.a * .4) * .55;
    col = mix(col, vec3(.50, .052, .030) * (.9 + .2 * pap.r), t.r * on * skip * .95);
    col = mix(col, vec3(.026, .025, .034), t.g * on * skip * .92);
  }
  o = vec4(srgb(col), 1.);
}
