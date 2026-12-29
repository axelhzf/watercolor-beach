// What the wet sand and the sea can mirror. Alpha: rock coverage.
uniform vec2 uRes;
out vec4 o;
void main(){
  vec2 uv=gl_FragCoord.xy/uRes; float m;
  vec3 d=discs(uv,withClouds(uv,sky(uv)));
  d=land(uv,d,m);
  o=vec4(d,m);
}
