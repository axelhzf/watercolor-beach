// Tileable noises every wash shares. r: cloudy, g: cell borders (foam lace), b: grain, a: broad
out vec4 o;
void main(){
  vec2 p=gl_FragCoord.xy/512.;
  vec2 w=vec2(fbm(p*8.+3.,vec2(8),3),fbm(p*8.+vec2(5,1),vec2(8),3));
  o.r=fbm(p*8.,vec2(8),5)*1.25+.5;
  o.g=cells(p*12.+w*.7,vec2(12)).x;
  o.b=fbm(p*48.,vec2(48),3)*1.3+.5;
  o.a=fbm(p*4.+w*.5,vec2(4),3)*1.35+.5;
}
