// Both sheets as one print: everything floating or settled, ready to be looked at
precision highp float;
precision highp sampler2D;
in vec2 vUv;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
layout(location = 2) out vec4 oM;
uniform sampler2D uA0, uA1, uA2, uA3, uB0, uB1, uB2, uB3, uMA, uMB, uWA, uWB;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  o0 = texelFetch(uA0, p, 0) + texelFetch(uA2, p, 0) + texelFetch(uB0, p, 0) + texelFetch(uB2, p, 0);
  o1 = texelFetch(uA1, p, 0) + texelFetch(uA3, p, 0) + texelFetch(uB1, p, 0) + texelFetch(uB3, p, 0);
  vec4 wa = texelFetch(uWA, p, 0), wb = texelFetch(uWB, p, 0);
  oM = vec4(texelFetch(uMA, p, 0).x, max(wa.z, wb.z) * .5, max(wa.w, wb.w), 1.);
}
