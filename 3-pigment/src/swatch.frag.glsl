// Test sheet. Plates for isolated washes, then the printed look
precision highp float;
precision highp sampler2D;
in vec2 vUv;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 oM;
uniform sampler2D uNoise;
void main() {
  vec2 uv = vUv; vec4 n = texture(uNoise, uv * 1.7);
  vec2 g = uv * vec2(4., 2.), f = fract(g) - .5; int i = int(floor(g.x)) + 4 * int(floor(g.y));
  float r = max(abs(f.x) * 1.0, abs(f.y) * 1.1) + (n.r - .5) * .16;
  float inWash = step(r, .38);
  o0 = o1 = vec4(0.);
  float d = i == 5 ? smoothstep(-.4, .4, f.y) : 1.;
  vec4 pick = vec4(i % 4 == 0, i % 4 == 1, i % 4 == 2, i % 4 == 3) * inWash * d;
  if (i < 4) o0 = pick; else o1 = pick;
  oM = vec4(inWash * float(i + 1) / 16., inWash * .6, 0., 0.);
}
