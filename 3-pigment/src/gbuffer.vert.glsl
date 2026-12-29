precision highp float;
in vec3 position;
in vec3 normal;
uniform mat4 modelMatrix;
out vec3 vN;
out vec3 vP;
void main() {
  vec3 p = (modelMatrix * vec4(position, 1.)).xyz;
  vN = normal; vP = p;
  // a camera with a shifted lens: always dead level, horizon at v = 0.42
  gl_Position = vec4(2. * p.x / 1.5, (2. * .42 - 1.) * p.z + 2. * (p.y - 2.), p.z - 1., p.z);
}
