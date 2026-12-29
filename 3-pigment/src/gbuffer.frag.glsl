precision highp float;
in vec3 vN;
in vec3 vP;
uniform float uId;
out vec4 o;
void main() {
  // the waterline, lapped unevenly
  float a = vP.x / vP.z * 210.;
  if (vP.y < min(vP.z, 110.) * .0016 * (sin(a) * .5 + sin(a * 2.7 + 1.) * .4 + sin(a * 6.1) * .25)) discard;
  vec3 n = normalize(vN);
  if (dot(n, vP - vec3(0., 2., 0.)) > 0.) n = -n;
  o = vec4(n.xy * .5 + .5, log(vP.z) / 7., uId / 16.);
}
