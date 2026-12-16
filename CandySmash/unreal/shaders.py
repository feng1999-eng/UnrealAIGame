"""Unlit sugar shading. Mesh UV0 is brush space, UV1/2 carry RGB and the submesh ID."""
LIB = """
struct FSugar {
    float4 at(Texture2D tex,float x,float y) {
        return tex.Load(int3(round(x),round(y),0));
    }
    float h(float x) {return frac(sin(x*12.341)*4337.231);}
    float brush(float x) {
        float i=floor(x),f=frac(x);
        return lerp(h(i),h(i+1.),f*f*(3.-2.*f));
    }
    float3 enamel(float3 dye, float v, float u, float speed){
    float t = v + .075*sin(6.*u+speed*.39);
    float stroke = brush(t*7. + .51*brush(u*9.-speed*.53));
    float3 c = lerp(dye * float3(.64,.36,.73),dye,smoothstep(.03,.45,t));
    c = lerp(c,float3(1.,.98,.88),.44*smoothstep(.31,.88,t));
    c += .17*stroke + .13*smoothstep(.75,.82,stroke);
    c += float3(.32,.36,.38)*(1.-smoothstep(.008,.038,abs(t-.78)));
    c += float3(.15,.14,.19)*(1.-smoothstep(0.,.022,abs(t-.21)));
    return c;
  }

    float2 rot(float2 p,float a) {
        float c=cos(a),s=sin(a);
        return float2(c*p.x-s*p.y,s*p.x+c*p.y);
    }
    float3 frameColor(float3 col,float2 uv) {
        float d=length((uv*2.-1.)*float2(1.225,1.));
        return lerp(col,float3(.088,.022,.132),.56*smoothstep(.52,1.48,d));
    }
    float3 rgb(float3 p) {return pow(max(.0,p),2.2);}
    float hash(float2 p) {
        float3 a=frac(p.xyx*float3(.1031,.11369,.13787));
        a+=dot(a,a.yzx+19.19);
        return frac((a.x+a.y)*a.z);
    }
    float noise(float2 p) {
        float2 f=frac(p),i=floor(p);
        f=f*f*(3.-2.*f);
        return lerp(lerp(hash(i),hash(i+float2(1,0)),f.x),
                    lerp(hash(i+float2(0,1)),hash(i+1.),f.x),f.y);
    }
    float out3(float k) {float a=1.-saturate(k);return 1.-a*a*a;}
};
FSugar m;
"""
MATS = {}
MESHES = {}
RENDERER = {}


def mesh(name,surface,motion,blend="glass",model=None):
    MATS[name]=(surface,motion,blend)
    MESHES[name]=model or name
    RENDERER[name]="mesh_particles"


TIME = """
float t=Life*4.8,hit=t-2.10;
float lift=smoothstep(.09,1.44,t);
float f=pow(saturate((t-1.68)/.42),1.95);
float up=smoothstep(.34,1.08,hit);
float squash=smoothstep(.0,.04,hit)*(1.-smoothstep(.075,.21,hit));
float charge=smoothstep(.045,1.04,t)*(1.-smoothstep(1.56,1.85,t));
float echo=smoothstep(.4,1.07,hit)*(1.-smoothstep(2.1,2.66,hit));
float3 center=float3(1.28*(1.-f)+1.12*sin(3.141593*f)-.96*(1.-lift)+.9*sin(3.141593*lift)+1.27*up,
                    5.43-4.26*f-3.65*(1.-lift)+1.82*up-.13*squash,
                    -1.06+1.22*f+.54*sin(3.141593*f)+2.13*(1.-lift)-.68*up);
"""
LOCAL = """
float3 raw=(BasePos-CenterWS).xzy*.01;
float3 p=raw;
"""
END = "return (p-raw).xzy*100.;"
ROT = """
float tag=round(HemUV.y);
float twist=tag==1. ? -2.86*lift-1.58*f-2.2*up : 0.;
float tilt=-.54+.33*lift-.24*f;
float grip=.42+2.04*lift-2.34*f+.48*up;
"""
TURN = """
p.xy=m.rot(p.xy,twist);
p.yz=m.rot(p.yz,tilt);
p.xy=m.rot(p.xy,grip);
"""
GLAZE = """
float3 N=normalize(p), V=normalize(EyePos-WorldPos).xzy;
N.yz=m.rot(N.yz,.590796);
V.yz=m.rot(V.yz,.590796);
if(dot(N,V)<0.) N=-N;
float3 dye=float3(SeedUV,HemUV.x);
float3 R = reflect(-V,N);
float edge = pow(1.-max(0.,dot(N,V)), 2.7);
float key = dot(N,normalize(float3(-.53,.8,.38)));
float gloss = max(0.,dot(R,normalize(float3(-.55,.65,.66))));
float3 base = dye;
float occlusion = 1.;
if(tag == 1.){
  float v = UV.y;
  occlusion = .56+.44*smoothstep(0.,.21,min(v,1.-v));
  base = lerp(base,float3(1.,.91,.84),.32*(1.-smoothstep(.019,.042,abs(v-.27))));
  base += .12*exp(-80.*pow(abs(v-.36),2.));
}
if(tag == 2.){
  float a = frac(UV.x*3.+UV.y*1.65);
  base = lerp(base,float3(1.,.99,.83),smoothstep(.67,.695,a)-smoothstep(.965,.99,a));
}
if(tag == 3.){
  float a = frac(UV.x*3.+UV.y*3.);
  base = lerp(float3(1.,.32,.12),base,smoothstep(.01,.19,a));
}
if(tag == 4.){
  float v = min(UV.y,1.-UV.y);
  base = lerp(float3(1.,.58,.28),base,smoothstep(.028,.047,v));
}
float3 shade = base * float3(.59,.29,.57) + float3(.09,.012,.056);
float3 c = lerp(shade,base,smoothstep(-.76,.53,key));
c = lerp(c, float3(1.,.96,.9), .25*smoothstep(.4,1.,key));
c += float3(.5,.19,.07)*max(0.,-N.y-.14);
c += float3(.19,.43,.78)*max(0.,N.x-.37);
c += .21*pow(gloss,7.) + .91*pow(gloss,84.);
c += float3(.65,.66,.87)*pow(max(0.,dot(R,normalize(float3(.56,.14,.74)))),85.);
c += float3(1.,.84,.55)*.54*pow(max(0.,dot(R,normalize(float3(.72,.8,-.5)))),16.);
c += float3(1.,.79,.75)*edge*.45;
c *= occlusion;

// Keep the painted stripes below the bloom threshold, with thin glossy highlights.
float coat = smoothstep(.89,.99,gloss) * occlusion;
float3 sugar = m.rgb(m.frameColor(saturate(c),ScreenUV.xy));
return sugar*.91 + float3(.018,.009,.026) + coat*float3(.78,.52,.37)
       + float3(.11,.25,.41)*edge*edge;
"""
mesh("Lollipop",TIME+ROT+"float3 p=ShadeN.xzy;"+TURN+GLAZE,TIME+LOCAL+ROT+TURN+"""
p*=float3(1.+.062*squash,1.-.112*squash,1.+.062*squash);
p*=smoothstep(.0,.24,t)*(1.-smoothstep(.43,1.03,hit));
p+=center;
"""+END,"opaque")

FRAME = "float frame=clamp(floor(Life*288.+.50),0.,288.);\n"
BRUSH = """
float3 dye=float3(SeedUV,HemUV.x);
float u=UV.x,v= UV.y*2.-.5;
float flow = u*13.-clock*2.;
v += .03*sin(flow) + (m.brush(flow)-.5)*.044;
float core = min(v,1.-v);
float rip = m.brush(6.*v+sin(u*8.)*.25);
float barb = 1.-smoothstep(.0,.14,abs(v-.27+.09*sin(6.*u)));
float a = smoothstep(-.035,.028, core);
a *= smoothstep(-.006,.013,u-(.28*barb+.08*rip)*pow(1.-u,2.));
a *= 1.-smoothstep(.973,1.,u);
float aura = max(0., 1.-abs(v-.5));
float3 c = m.enamel(dye,v,u,clock*3.);
c += float3(.88,.77,.54)*(.43*pow(u,5.)+.45*(1.-smoothstep(0.,.05,core)));

float glimmer = pow(saturate(1.-abs(v-.72)*21.),2.) * smoothstep(.17,.9,u);
float3 enamel = m.rgb(saturate(lerp(dye,c,a)));
enamel += glimmer * lerp(float3(.31,.44,.73),float3(.88,.44,.13),dye.r);
return float4(enamel,power*max(a,.49*aura*aura*smoothstep(0.,.23,u)));
"""
# A vertex address is independent of the strip address shared by both edges.
for name,model,row,start,stop,stride in [
        ("Spirals","Orbit",289,0,288,1),
        ("Downstroke","Swing",578,100,134,1),
        ("Shards","Detonation",613,125,168,6)]:
    addr = FRAME+f"""
    float valid=step({start}.,frame)*step(frame,{stop}.);
    float row={row}.+(clamp(frame,{start}.,{stop}.)-{start}.)*{stride}.;
    """
    surface = addr+f"""
    float power=valid*m.at(MotionTex,JointUV.x,row+HemUV.y).a;
    float clock=Life*4.8-{2.1 if name=="Shards" else 0.0};
    """+BRUSH
    motion = LOCAL+addr+"p=valid*m.at(MotionTex,JointUV.y,row+RowUV.x).xyz;"+END
    mesh(name,surface,motion,model=model)
mesh("Cracks",TIME+"""
float v=abs(UV.x-.5)*2.;
float fire=1.-smoothstep(.31,1.24,hit+.36*UV.y);
float3 c=lerp(float3(.12,.018,.092),float3(.88,.21,.31),smoothstep(.7,.94,v));
c+=float3(1.2,.27,.12)*(1.-smoothstep(.03,.22,v))*fire;
return float4(m.rgb(saturate(c)),step(.0,hit)*(1.-smoothstep(.65,1.18,hit)));
""",TIME+LOCAL+"p*=m.out3(hit/.15);"+END,model="Fissure")
mesh("Vortex",TIME+"""
float2 p=(UV*2.-1.)*float2(1.,-1.);
float r=length(p),time=hit*3.1+2.6*m.out3(hit/1.1);
float theta = atan2(p.y,p.x)+3.55*pow(r,.82) - time;
float k = theta * .95492966;
float i = floor(k)-6.*floor(k/6.), v = frac(k);
float wave = sin(theta*3.-r*8.+time);
float tip = .683+.251*v+.033*wave + .046*m.brush(8.*v);
float a = 1.-smoothstep(tip-.035,tip+.006,r);
float edge = min(v,1.-v);
a *= smoothstep(-.05,.018+max(0.,r-.58)*.42,edge);
float3 dye = float3(1.,.067,.49);
if(i==1. || i==4.) dye = float3(1.,.71,.055);
if(i==3.) dye = float3(.19,.68,1.);
if(i==5.) dye = float3(.85,.13,.75);
float3 c = m.enamel(dye,v,r,-time);
c *= .65+.35*smoothstep(.0,.22,edge);
c += float3(.26,.32,.32)*(1.-smoothstep(.013,.07,abs(v-.14)));
c += float3(.32,.19,.13)*(1.-smoothstep(.0,.8,r));
c += .26*(1.-smoothstep(.008,.04,abs(r-tip+.08)));
float haze = 1.-smoothstep(.45,.94,r);

float fine = 1.-smoothstep(.002,.014,abs(v-.86-.032*wave));
float3 echoColor = m.rgb(saturate(lerp(float3(.88,.09,.28),c,a)));
echoColor += fine * float3(.36,.54,.72) * smoothstep(.2,.8,r);
return float4(echoColor,pow(saturate(echo),1.55)*max(.74*haze,.9*a));
""",TIME+LOCAL+"""
p.xz*=4.28*(.55+.45*m.out3((hit-.22)/.65))*(1.-.45*smoothstep(4.23,4.78,t));
p.y=.052;
"""+END,model="Disc")
mesh("Flash",TIME+"""
float2 q=UV*2.-1.;
float r=length(q),a=atan2(-q.y,q.x);
float u = 30.*(a/6.2831853+.5);
float blade = max(0.,1.-abs(frac(u)-.5)*2.);
float tip = .47 + .36*blade*blade*(.64+.36*sin(hit*13.+floor(u)*4.7));
float hot = 1.-smoothstep(tip-.13,tip+.004,r);
float shards = 1.-smoothstep(.69,.72,r-.19*blade*m.brush(floor(u)));
float rim = 1.-smoothstep(.011,.059,abs(r-.57-.05*sin(a*3.+4.*hit)));
float core = 1.-smoothstep(.13,.57,r);
float3 col = lerp(float3(1.,.11,.16),float3(1.,.64,.04),hot);
col += float3(.19,.32,.49)*(core+.38*hot+.44*rim);
float opacity = .63*hot+.24*shards+.77*rim+.41*core;

float shock = 1.-smoothstep(.005,.025,abs(r-.83*m.out3(hit/.33)));
float3 burst = m.rgb(saturate(col)) + shock*float3(.34,.74,1.55);
return float4(burst,saturate(opacity+.83*shock)*smoothstep(.0,.035,hit)*(1.-smoothstep(.18,.57,hit)));
""",TIME+LOCAL+"p.xz*=3.39*m.out3(hit/.17);p.y=.068;p.z+=.16;"+END,model="Disc")

# Instanced transforms. The FBX rest mesh has a grid layout for editing.
for model,base,columns in [("Treats",1500,5),("Rubble",1575,10),("Confetti",1773,10)]:
    addr=FRAME+f"""
    float i=round(JointUV.x),addr={base}.+3.*i;
    float4 pos=m.at(MotionTex,addr,frame),q=m.at(MotionTex,addr+1.,frame);
    float3 scale=float3(pos.w,m.at(MotionTex,addr+2.,frame).xy);
    """
    grid="float2(2.,2.)" if columns==5 else "float2(5.,3.)"
    turn="p+=2.*cross(q.xyz,cross(q.xyz,p)+q.w*p);"
    motion=LOCAL+addr+f"""
    p.xy-=float2(fmod(i,{columns}.),floor(i/{columns}.))-{grid};
    p*=scale;
    """+turn+"p+=pos.xyz;"+END
    surface=addr+"float tag=round(HemUV.y);float3 p=ShadeN.xzy/max(scale,.0001);"+turn
    surface+=GLAZE if model=="Treats" else """
    float3 n=normalize(p);
    float3 light=lerp(float3(.52,.05,.18),float3(.54,.42,.42),.5+.5*n.y);
    light+=float3(.67,.55,.42)*saturate(dot(n,normalize(float3(-4.,7.,2.))));
    return float3(SeedUV,HemUV.x)*light;
    """
    mesh(model,surface,motion,"opaque")

MATS["Courtyard"]=("""
float2 p=m.rot(WorldPos.xy*.01,.79)*float2(1.,-1.);
float2 a=p+float2(.35,1.43);
float fog=.54*m.noise(a*.62)+.33*m.noise(a*2.3)+.13*m.noise(a*8.4);
float grit=m.noise(a*35.);
float2 tiles=(a+(fog-.5)*.04+(grit-.5)*.009)/3.45;
float2 uv=frac(tiles),d=min(uv,1.-uv);
float joint=min(d.x,d.y);
float shade=m.hash(floor(tiles));
float3 col=lerp(float3(.51,.31,.33),float3(.71,.48,.47),.39+.64*(fog-.5)+.24*shade);
col+=(grit-.5)*.035+(m.hash(floor(p*141.))-.5)*.024;
col*=.825+.175*smoothstep(.001,.005,joint);
col+=.055*(1.-smoothstep(.004,.011,joint))*step(.004,joint)*step(.5,max(uv.x,uv.y));
float dist=min(11.38-abs(p.x),10.38-abs(p.y));
col*=.46+.54*smoothstep(-.1,1.33,dist);
col*=.7+.3*smoothstep(.1,3.,dist);
float light=smoothstep(-.5,.35,sin(.93*p.x+.32*p.y+2.)+.6);
col+=float3(1.,.64,.34)*light*(.08+.07*fog);
col*=1.-.39*smoothstep(4.5,14.,length(p));
col+=float3(.075,.03,.12)*smoothstep(4.,12.,length(p));
return m.rgb(m.frameColor(col,ScreenUV.xy));
""","","opaque")
MATS["Panels"]=("""
float3 wp=WorldPos.xzy*.01;
float3 c=float3(SeedUV,HemUV.x)*(.8+.24*dot(ShadeN.xzy,normalize(float3(.32,.88,.43))));
float a=m.noise(wp.xz*3.+wp.y*.63);
float b=m.noise(wp.xz*31.+wp.y*2.);
float sun=smoothstep(-.3,.69,cos(wp.x*.93-wp.z*.35+wp.y*.72));
float3 paint=c*(.59+.15*a+.068*b+.28*sun);
paint*=.61+.39*smoothstep(.0,1.,wp.y);
paint=lerp(paint,float3(.22,.11,.24),.06+.5*smoothstep(10.,19.,length(wp))+.32*smoothstep(4.,12.,wp.y));
return m.rgb(m.frameColor(paint*float3(.998,.995,1.035),ScreenUV.xy));
""","","opaque")

# Each Niagara particle carries its own row index. Plane offsets face the camera.
CARD = FRAME+"""
float i=round(Grain*512.);
float2 q=UV*2.-1.;
"""
FACE = """
float3 view=normalize(EyePos-CenterWS).xzy;
float3 right=normalize(cross(float3(0.,1.,0.),view));
float3 top=cross(view,right);
p=pos.xyz+off.x*right+off.y*top;
float3 eye=(EyePos-CenterWS).xzy*.01;
if(p.y<.042 && eye.y>.1) p=eye+(p-eye)*((eye.y-.042)/(eye.y-p.y));
"""
mesh("Glint",CARD+"""
float3 tint=m.at(MotionTex,3.*i+2.,frame).rgb;
float strength=m.at(MotionTex,3.*i,frame).a;
q=abs(q);
float star=max(0.,1.-max(q.x,q.y)-21.*q.x*q.y);
float halo=pow(saturate(1.-length(q)),4.);
float facet = pow(saturate(1.-11.*abs(q.x-q.y)-2.9*length(q)),3.);
return float4(tint*(star*star*1.64+halo*.32)+star*star*star*.66+facet*float3(.36,.65,.88),strength);
""",LOCAL+CARD+"""
float4 pos=m.at(MotionTex,3.*i,frame);
float3 params=m.at(MotionTex,3.*i+1.,frame).xyz;
float2 off=m.rot(q*params.xy,params.z);
"""+FACE+END,"add","Disc")
for layer in ("Halo","Shadow"):
    shadow=layer=="Shadow"
    addr=CARD+("i=i<25.?8.+i*2.:57.;" if shadow else "")+"""
    float4 pos=m.at(MotionTex,1380.+2.*i,frame);
    float4 tint=m.at(MotionTex,1381.+2.*i,frame);
    """
    plane="p=pos.xyz+float3(off.x,0.,off.y);"
    orient=plane if shadow else FACE+"if(i==4.||i==59.) "+plane
    surface=addr+"float falloff=pow(saturate(1.-dot(q,q)),3.)*tint.a;"
    surface+="return float4(.015,.0015,.026,1.-pow(saturate(1.-falloff),2.23));" if shadow else "return float4(tint.rgb*falloff*(i==4.?.13:(i==59.?.29:(i==58.?.31:.39))),1.);"
    mesh(layer,surface,LOCAL+addr+"float2 off=q*pos.w;"+orient+END,"glass" if shadow else "add","Disc")

