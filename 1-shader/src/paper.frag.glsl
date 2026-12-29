// The sheet itself, fixed to the screen. r: tooth, g: fibres, b: baren marks, a: wood grain
uniform vec2 uRes; uniform float uPx, uSeed; // uPx: css pixels per device pixel
out vec4 o;
float fibre(vec2 p,float s){
  float m=0.;
  vec2 c=floor(p);
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){
    vec2 id=c+vec2(i,j); vec2 h=h22(id+s); if(h21(id+s*3.)>.42) continue;
    vec2 q=p-id-h; float a=h.x*6.28+h.y; float bend=(h.y-.5)*1.6;
    q=mat2(cos(a),-sin(a),sin(a),cos(a))*q; q.y-=bend*q.x*q.x;
    float len=.25+.45*h.y; m=max(m,falls(.022,.0,abs(q.y))*falls(len,len*.5,abs(q.x))*(.4+.6*h.x)); }
  return m;
}
void main(){
  vec2 p=gl_FragCoord.xy*uPx+uSeed*13.; // css pixels
  float tooth=fbm(p/2.9,vec2(4096),3)*1.0+fbm(p/9.,vec2(4096),2)*.25;
  float f=max(fibre(p/54.,1.),max(fibre(p/31.,5.)*.7,fibre(p/90.,8.)));
  // baren: overlapping arcs from the printer's disc
  vec2 c=floor(p/170.); float b=0.;
  for(int j=-1;j<=1;j++)for(int i=-1;i<=1;i++){ vec2 id=c+vec2(i,j),h=h22(id+2.); vec2 q=p-(id+h)*170.; float r=length(q);
    b+=sin(r*.42+h.x*9.)*falls(130.,40.,abs(r-70.*h.y-40.))*smoothstep(-.2,.7,sin(atan(q.y,q.x)*1.+h.x*6.3)); }
  float grain=fbm(vec2(p.x/160.,p.y/2.6),vec2(4096),4); // wood grain, for the big flats
  o=vec4(.5+tooth*.8,f,.5+b*.16,.5+grain*.9);
}
