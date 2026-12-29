// The visitor's clear water: how wet, how much pigment it lifted, where it pushed it.
uniform sampler2D uPrev, uNoise;
uniform vec2 uRes; uniform float uDt;
uniform vec4 uDrop, uDropFrom; // xy position (u*1.5,v), z radius, w strength ; previous position
out vec4 o; // water, lifted, push xy
void main(){
  vec2 px=1./uRes, uv=gl_FragCoord.xy*px;
  vec4 c=texture(uPrev,uv);
  float l=texture(uPrev,uv-vec2(px.x,0)).r,r=texture(uPrev,uv+vec2(px.x,0)).r,d=texture(uPrev,uv-vec2(0,px.y)).r,u=texture(uPrev,uv+vec2(0,px.y)).r;
  float n=texture(uNoise,uv*vec2(3.,2.)).r;
  float k=clamp((n-.25)*1.6,.05,1.)*min(1.,uDt*48.);
  float w=mix(c.r,(l+r+d+u)*.25,k);
  vec2 g=vec2(r-l,u-d);
  vec2 p=vec2(uv.x*1.5,uv.y), ab=uDrop.xy-uDropFrom.xy;
  float t=dot(ab,ab)>1e-9?clamp(dot(p-uDropFrom.xy,ab)/dot(ab,ab),0.,1.):1.;
  float q=length(p-uDropFrom.xy-ab*t)/max(uDrop.z,1e-4)+(n-.5)*.9;
  w=min(1.,w+uDrop.w*(1.-smoothstep(.15,1.,q))*uDt);
  w=max(0.,w*exp(-uDt/3.4)-uDt*.006);
  float lift=c.g+(min(1.,w*1.5)-c.g)*uDt*(w*1.5>c.g?2.2:.13);
  vec2 push=(c.ba-g*uDt*.2)*exp(-uDt/9.);
  float len=length(push); push*=min(1.,.006/max(len,1e-5));
  o=vec4(w,lift,push);
}
