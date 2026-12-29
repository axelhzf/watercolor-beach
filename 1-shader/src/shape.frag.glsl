// One pass per layer: signed distance to the fractured outline, and a carved relief behind it.
uniform sampler2D uSeg, uHead, uRib;
uniform int uCount;
uniform vec2 uRes;
uniform float uSeed;
out vec4 o; // signed distance (+ inside), relief, crease, piece id

float outline(vec2 p,int s,int n){
  float d=1e9; bool ins=false;
  for(int i=0;i<n;i++){
    vec4 e=texelFetch(uSeg,ivec2(s+i,0),0); vec2 ab=e.zw-e.xy, ap=p-e.xy;
    vec2 q=ap-ab*clamp(dot(ap,ab)/dot(ab,ab),0.,1.); d=min(d,dot(q,q));
    if((e.y>p.y)!=(e.w>p.y) && p.x<ab.x*(p.y-e.y)/ab.y+e.x) ins=!ins;
  }
  return ins?sqrt(d):-sqrt(d);
}
vec2 block(vec2 p){ vec4 c=cells(p,vec2(512)); return (c.zw-.5)*smoothstep(0.,.12,c.x); }

void main(){
  vec2 uv=gl_FragCoord.xy/uRes, p=vec2(uv.x*1.5,uv.y);
  vec2 soft=vec2(fbm(p*22.+uSeed,vec2(512),4),fbm(p*22.+vec2(40.,9.),vec2(512),4));
  vec2 b1=block(p*vec2(24.,11.)+soft*.8);
  float best=-.25; float id=0.; vec4 rs=vec4(0); vec2 q=p;
  for(int j=0;j<uCount;j++){
    vec4 bb=texelFetch(uHead,ivec2(j,1),0);
    vec2 far=max(max(bb.xy-p,p-bb.zw),0.);
    if(dot(far,far)>.0036){ best=max(best,-length(far)); continue; }
    vec4 hd=texelFetch(uHead,ivec2(j,0),0), k=texelFetch(uHead,ivec2(j,2),0);
    float d=outline(p,int(hd.x),int(hd.y));
    if(d>0.||(best<=0.&&d>best)){ best=d; id=float(j)+1.; rs=hd; q=p+(soft*.014+b1*.009)*max(k.x,.3); }
  }
  // relief: each authored ridge is a tent; where two tents meet, a fissure
  float h1=-9.,h2=-9.,r1=-1.;
  for(int i=0;i<int(rs.w);i++){
    vec4 e=texelFetch(uRib,ivec2(int(rs.z)+i,0),0), k=texelFetch(uRib,ivec2(int(rs.z)+i,1),0);
    float rid=texelFetch(uRib,ivec2(int(rs.z)+i,2),0).x;
    vec2 ab=e.zw-e.xy, ap=q-e.xy; float t=clamp(dot(ap,ab)/dot(ab,ab),0.,1.);
    float d=length(ap-ab*t), side=ab.x*ap.y-ab.y*ap.x;
    float h=mix(k.x,k.y,t)-d*(side<0.?k.z:k.w);
    if(rid==r1) h1=max(h1,h); else if(h>h1){ h2=h1; h1=h; r1=rid; } else h2=max(h2,h);
  }
  o=vec4(best,rs.w>0.?h1:0.,clamp((h1-h2)*40.,0.,1.),id);
}
