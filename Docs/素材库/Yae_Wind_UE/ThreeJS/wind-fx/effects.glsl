// Projected wind plane and the equatorial sheet cutting across the vortex.
uniform float t,spin,tilt,roll,power,extension,ratio,burst,fade,whirl;
uniform sampler2D noiseTex;
uniform vec2 scale;
#define PI 3.14159265359
#define TAU 6.28318530718
#define white vec3(1.)
float n(vec2 p){ return texture2D(noiseTex,p/256.).r; }
float smoothNoise(vec2 p){
 vec2 i=floor(p),k=fract(p);k=k*k*(3.-2.*k);
 return n(i+.5+k);
}
vec2 turn(vec2 p,float a){return mat2(cos(a),-sin(a),sin(a),cos(a))*p;}
float sq(float v){return v*v;}
float sat(float v){return clamp(v,0.,1.);}
float band(float d,float w){return 1.-smoothstep(w*.3,w,abs(d));}
vec4 over(vec4 a,vec4 b){
 float f=b.a+a.a*(1.-b.a);
 return vec4(mix(a.rgb,b.rgb,b.a/max(f,.00001)),f);
}
vec3 core(vec2 uv,float r,float ang,float tick){
 float z=sqrt(max(0.,1.-r*r));
 float lat=acos(z);
 float layer=0.,cut=0.,fine=0.;
 for(int i=0;i<3;i++){
  float f=float(i);
  vec2 xy=turn(uv,f*2.23+.39*sin(tick*1.55+f)+lat*(1.12-.19*f));
  float c=xy.y+.11*sin(xy.x*2.+tick*2.+f);
  float a=atan(xy.x,z+.03);
  float speed=tick*(1.+.23*f);
  float warp=.54*sin(c*4.1+a*1.21+f+speed*.38)+.10*sin(c*7.-a*1.9+f+tick);
  vec2 st=vec2((a-speed)*1.13+f*77.,(c+.33*warp)*8.4+f*45.);
  float v=smoothNoise(st),w=smoothNoise(st*vec2(1.06,2.45));
  layer+=v/3.;
  cut+=smoothstep(.57,.80,v*.68+w*.32);
  fine+=smoothstep(.64,.82,w)*.56;
 }
 float spiral=.5+.5*sin(ang*3.-r*13.+tick*5.+layer*4.);
 float turbulence=layer+.094*spiral;
 vec3 color=mix(vec3(.018,.12,.41),vec3(.073,.67,.98),smoothstep(.29,.73,turbulence));
 color=mix(color,vec3(.76,.98,1.),sat(cut*.81+fine*.34));
 color+=vec3(.32,.4,.36)*fine;
 color+=vec3(.32,.56,.59)*pow(r,4.);
 color=mix(color,white,smoothstep(.95,1.0,r));
 color+=vec3(.46,.72,.8)*exp(-r*r*7.);
 return color;
}
void main(){
 vec2 p=turn((st-.5)*scale,roll);
 vec2 s=vec2(p.x,p.y/tilt);
 float r=length(p),d=length(s);
 float a=atan(s.y,s.x);float b=atan(p.y,p.x);
 float tick=t;
 float line=smoothNoise(vec2(d*81.,tick*13.));
 float grain=n(p*850.+floor(t*24.)*19.);
 vec4 outp=vec4(.36,.77,1.,.30*exp(-6.*r*r));
 // Squared tip envelope and uneven, trailing brush streaks.
 float edge=0.,ring=0.,fog=0.,wind=0.,trail=0.;
 if(extension>.001&&d<extension*1.45){
  float u=d/extension;
  float rot=a-spin+.28*u*u+.075*sin(3.*u+t*6.);
  float noise=smoothNoise(vec2(rot*2.,u*33.+tick*2.))-.5;
  float angle=mod(rot+.785398,1.570796)-.785398;
  float variation=.027*sin(3.*a-spin*3.+t*9.)+.021*sin(a+tick*13.);
  float w=.215*pow(max(0.,1.-u),1.16)+.016*(1.-u)+.003;
  float dist=abs(angle)*u+variation*.45*u+.021*(line-.45)*u+.012*noise;
  float body=1.-smoothstep(w-.008,w+.008,dist);
  float tip=1.-smoothstep(.93,1.03,u+.06*noise);
  float press=1.-smoothstep(.0,.38,dist-w);
  float angle2=mod(rot+.785398+.24,1.570796)-.785398;
  float smear=1.-smoothstep(w*.3,w+.06,abs(angle2)*u+.04*(line-.5));
  float edgeB=1.-smoothstep(w*.1,w+.11,dist);
  float strokes=smoothNoise(vec2(u*44.,3.*cos(a*3.-tick*9.)));
  float streak=smoothstep(.47,.79,strokes);
  float thin=smoothstep(.7,.9,smoothNoise(vec2(u*150.,cos(a*4.-spin)*3.)));
  fog=press*tip*.22+exp(-u*u*3.3)*.52;
  trail=(smear*.49+edgeB*.55+streak*.53+thin*.65)*tip;
  edge=(body+.4*edgeB+.07*grain)*tip;
  wind=max(body*tip,(trail+.07)*edgeB);
  float scratch=.05*(line-.5)+.025*noise;
  ring=smoothstep(.64,.88,u)*(1.-smoothstep(.95,1.16,u+scratch));
  ring*=smoothstep(.32,.84,smoothNoise(vec2(u*72.,cos(a-t*8.)*3.))+thin*.6);
  outp=over(outp,vec4(.74,.92,1.,sat(fog+trail*.37+ring*.29)*power));
  outp=over(outp,vec4(mix(vec3(.81,.96,1.),white,body),sat(edge*1.1+wind*.41)*power));
 }
 float radius=ratio;
 float z=r/max(radius,.0001);
 if(z<1.58){
  vec3 col=core(p/radius,min(z,1.),b,t*1.04);
  float rim=band(z-1.,.24);
  outp=over(outp,vec4(.48,.9,1.,.86*rim));
  outp=over(outp,vec4(col,1.-smoothstep(.99,1.014,z+.009*(grain-.5))));
  float front=band(p.y/radius+.6*tilt,.17)*smoothstep(-.3,.9,-p.y/radius);
  outp=over(outp,vec4(.9,1.,1.,power*front*(.18+.4*line)));
 }
 if(burst>.0){
  float k=r/radius;
  float ribs=sin(b*12.-t*18.+k*7.);
  float v=smoothNoise(vec2(k*156.,6.*cos(b+2.*k-t*5.)));
  float w=smoothNoise(vec2(k*35.,5.*sin(b*3.-t*13.)));
  float foam=smoothstep(.38,.71,v*.43+.57*w+.08*ribs);
  float j=.035*ribs+.02*(grain-.5);
  float radial=1.-smoothstep(.98,1.09,k+j);
  vec3 whitehot=mix(vec3(.22,.68,1.),white,sat(.89-k*k+.56*foam+.21*w));
  whitehot+=vec3(.5,.4,.35)*smoothstep(.86,.99,k);
  outp=over(outp,vec4(whitehot,sat(radial*burst*1.5)));
  outp=over(outp,vec4(.9,.98,1.,sat(foam*burst*(1.-smoothstep(.91,1.29,k)))));
 }
 outp.rgb+=.025*(grain-.5);
 gl_FragColor=vec4(outp.rgb,sat(outp.a)*fade);
}
