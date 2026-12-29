// Where the relief folds: the raw marks from which the key block's inner lines are drawn
layout(location = 0) out vec4 o;
uniform vec2 uPx;
void main() {
  vec4 c = texture(uG, vUv); float id = floor(c.a * 16. + .5), z = exp(c.b * 7.);
  o = vec4(0.);
  if (id < RIDGE_NEAR + .5 || id == STONES || id == SHALLOWS) return;
  vec2 nc = c.xy * 2. - 1.; vec3 n0 = vec3(nc, sqrt(max(1. - dot(nc, nc), 0.)));
  float inner = 0., crease = 0.;
  for (int i = 0; i < 12; i++) {
    float a = float(i) * .5236; vec4 s = texture(uG, vUv + vec2(cos(a), sin(a)) * (i % 2 == 0 ? 1.5 : .8) * uPx);
    if (floor(s.a * 16. + .5) != id) continue;
    inner += band(.02, .07, (exp(s.b * 7.) - z) / z * (id == CLIFF ? 1.5 : 2.6));
    vec2 ns = s.xy * 2. - 1.; crease += band(.25, .75, 1. - dot(n0, vec3(ns, sqrt(max(1. - dot(ns, ns), 0.)))));
  }
  o = vec4(sat(inner / 5. + crease / 6.));
}
