precision highp float;
in vec2 vUv;
out vec4 o;
uint H(uvec2 p) { p = p * uvec2(1597334673u, 3812015801u); uint h = (p.x ^ p.y) * 1597334673u; h ^= h >> 16; h *= 2246822519u; h ^= h >> 13; return h; }
vec2 g2(ivec2 i, int per, uint s) { i = ((i % per) + per) % per; uint h = H(uvec2(i) + s * 7919u); float a = float(h & 65535u) / 65535. * 6.2832; return vec2(cos(a), sin(a)); }
float gn(vec2 p, int per, uint s) {
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p), u = f * f * f * (f * (f * 6. - 15.) + 10.);
  float a = dot(g2(i, per, s), f), b = dot(g2(i + ivec2(1, 0), per, s), f - vec2(1, 0)), c = dot(g2(i + ivec2(0, 1), per, s), f - vec2(0, 1)), d = dot(g2(i + ivec2(1, 1), per, s), f - vec2(1, 1));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
float fbm(vec2 uv, int per, int oct, uint s) { float v = 0., a = .5; for (int i = 0; i < oct; i++) { v += a * gn(uv * float(per), per, s + uint(i)); per *= 2; a *= .5; } return clamp(v * 1.25 + .5, 0., 1.); }
float cell(vec2 uv, int per, uint s) {
  vec2 p = uv * float(per); ivec2 i = ivec2(floor(p)); vec2 f = fract(p); float d1 = 9., d2 = 9.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    ivec2 c = ((i + ivec2(x, y)) % per + per) % per; uint h = H(uvec2(c) + s * 104729u);
    float d = length(vec2(x, y) + vec2(float(h & 65535u), float(h >> 16)) / 65535. - f);
    if (d < d1) { d2 = d1; d1 = d; } else d2 = min(d2, d);
  }
  return d2 - d1;
}
void main() { o = vec4(fbm(vUv, 4, 6, 3u), fbm(vUv, 5, 6, 40u), cell(vUv + (fbm(vUv, 6, 4, 90u) - .5) * .12, 14, 5u), fbm(vUv, 64, 3, 70u)); }
