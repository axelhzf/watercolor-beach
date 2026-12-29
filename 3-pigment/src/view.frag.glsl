layout(location = 0) out vec4 o;
uniform vec4 uRect;
uniform int uMode; // 0 relief, 1 silhouette, 2 noise tile
void main() {
  vec2 uv = (gl_FragCoord.xy - uRect.xy) / uRect.zw;
  if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) { o = vec4(1.); return; }
  float id = idAt(uv);
  vec2 n = texture(uG, uv).xy * 2. - 1.;
  if (uMode == 2) { vec4 t = N(uv * vec2(3., 2.)); o = vec4(uv.x < .5 ? vec3(uv.y < .5 ? t.r : t.g) : vec3(uv.y < .5 ? t.b : t.a), 1.); return; }
  if (uMode == 1) o = vec4(vec3(id > 0. ? .05 : uv.y < HORIZON ? .8 : .92), 1.);
  else o = vec4(id > 0. ? vec3(n * .5 + .5, 1.) * (.45 + .55 * dot(vec3(n, sqrt(max(0., 1. - dot(n, n)))), normalize(uLight))) : vec3(uv.y < HORIZON ? .75 : .9), 1.);
}
