// Washi, fixed for good: r height, g long fibres, b baren marks (suji-zuri), a speckle (goma-zuri)
precision highp float;
precision highp sampler2D;
in vec2 vUv;
layout(location = 0) out vec4 o;
uniform sampler2D uNoise, uFibres;
uniform vec2 uScale;   // how many reference heights this target spans
uniform vec2 uOrigin;
uniform float uSeed;
float h1(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
void main() {
  vec2 p = uOrigin + vUv * uScale; // 1 unit = height of the picture
  float fib = texture(uFibres, p * 1.35).r, fib2 = texture(uFibres, p.yx * 1.9 + .37).r;
  vec2 r1 = mat2(.857, .515, -.515, .857) * p;
  float cloud = texture(uNoise, p * .8 + uSeed * .1).r, grain = texture(uNoise, r1 * 1.7).a, fine = texture(uNoise, r1.yx * 3.3 + .3).a;
  float height = .5 + (grain - .5) * .38 + (fine - .5) * .58 + (cloud - .5) * .25 + (fib + fib2 - .25) * .35;
  // the baren travels in long flat arcs
  vec2 c = p - vec2(.75, -2.4); float r = length(c) + (texture(uNoise, p * .35).g - .5) * .035;
  float arcs = sin(r * 210. + (texture(uNoise, p * vec2(.5, .9)).r - .5) * 14.) * .5 + .5;
  float where = smoothstep(.42, .72, texture(uNoise, vec2(p.x * .7, r * 1.9) + .13).r);
  vec4 g = texture(uNoise, r1 * 5. + .5);
  float speck = smoothstep(.70, .84, g.a) * smoothstep(.50, .68, texture(uNoise, p * 1.3 + .77).g);
  o = vec4(clamp(height, 0., 1.), clamp(max(fib, fib2 * .7), 0., 1.), arcs * where, speck);
}
