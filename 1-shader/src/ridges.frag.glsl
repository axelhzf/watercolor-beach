uniform sampler2D uFar, uNear;
uniform vec2 uRes;
out vec4 o; // far distance, near distance, far face, near face
void main(){ vec2 p=gl_FragCoord.xy/uRes; vec4 a=texture(uFar,p),b=texture(uNear,p); o=vec4(a.x,b.x,a.y+a.z*.4,b.y+b.z*.4); }
