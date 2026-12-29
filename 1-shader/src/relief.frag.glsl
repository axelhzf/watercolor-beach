// Turns the relief into faces a brush would see: two tilt components and a crack mask.
uniform sampler2D uShape;
uniform vec2 uRes, uGrain; // uGrain: facet frequency across, up
uniform float uTilt;
out vec4 o; // signed distance, face x, face y, crack
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy), m=ivec2(uRes)-1;
  vec4 s=texelFetch(uShape,c,0);
  vec2 g=vec2(0); const int R=9;
  #define S(x,y) texelFetch(uShape,clamp(c+ivec2(x,y),ivec2(0),m),0)
  vec4 l=S(-R,0),r=S(R,0),d=S(0,-R),u=S(0,R);
  if(l.w!=s.w) l=s; if(r.w!=s.w) r=s; if(d.w!=s.w) d=s; if(u.w!=s.w) u=s;
  g=vec2(r.y-l.y,u.y-d.y)*uRes.y/float(2*R);
  vec2 p=vec2(gl_FragCoord.x/uRes.x*1.5,gl_FragCoord.y/uRes.y);
  vec2 w=vec2(fbm(p*30.,vec2(512),4),fbm(p*30.+17.,vec2(512),4));
  vec4 a=cells(p*uGrain+w*.8,vec2(512));
  vec2 n=clamp(-g,-1.6,1.6)*.75+(a.zw-.5)*vec2(1.5,1.1)*uTilt;
  float keep=smoothstep(.0,.26,fbm(p*26.+5.,vec2(512),3)*2.);
  float cr=(1.-smoothstep(.0,.05,a.x))*keep*.35;
  // creases: how many pixels from the line where two tents meet
  float slope=length(vec2(S(1,0).z-S(-1,0).z,S(0,1).z-S(0,-1).z))*.5;
  cr=max(cr,(1.-smoothstep(1.,2.8,s.z/max(slope,1e-3)))*step(s.z,.7)*.95);
  o=vec4(s.x,n,cr);
}
