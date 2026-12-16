"""HLSL for the editable, unlit UE materials. Units in the formulas are metres.
The basis is the Three.js stage: X to screen right, Y up, Z towards camera.
"""

COMMON = """
struct FWindMath {
    float2 turn(float2 p,float a) {
        float s,c; sincos(a,s,c);
        return float2(c*p.x-s*p.y,s*p.x+c*p.y);
    }
    float hash(float3 p) {
        p=frac(p*float3(.1031,.103,.0973)); p+=dot(p,p.yxz+33.33);
        return frac((p.x+p.y)*p.z);
    }
    float noise3(float3 p) {
        float3 i=floor(p), f=frac(p); f=f*f*(3.-2.*f);
        float2 k=float2(0,1);
        return lerp(
            lerp(lerp(hash(i),hash(i+k.yxx),f.x),lerp(hash(i+k.xyx),hash(i+k.yyx),f.x),f.y),
            lerp(lerp(hash(i+k.xxy),hash(i+k.yxy),f.x),lerp(hash(i+k.xyy),hash(i+1.),f.x),f.y),f.z);
    }
    float fbm(float3 p) {
        return .54*noise3(p)+.27*noise3(p*2.17+3.)+.13*noise3(p*4.5+1.)+.06*noise3(p*9.1+9.);
    }
    float3 stage(float3 p) { return float3(p.y,p.z,-p.x)*.01; }
    float3 ue(float3 p) { return float3(-p.z,p.x,p.y)*100.; }
    float3 rgb(float3 c) { return pow(max(c,0.),2.2); }
};
FWindMath m;
"""

TIME = """
float t=CastTime<0.?Seconds:CastTime;
float age=CastTime<0.?3.:CastTime;
float hit=age-6.94;
float launch=smoothstep(5.36,5.65,age);
float charge=smoothstep(.02,1.32,age)*(1.-smoothstep(0.,.23,hit));
float spread=smoothstep(.94,2.16,age)*(1.-smoothstep(-.04,.16,hit));
float flash=exp(-pow(abs(age-2.02)/.19,2.));
float lift=(-.52*(1.-charge)+sin(t*3.6)*.01*charge)*(1.-launch);
float scaleBall=.0001+charge*(.9999+.02*sin(t*8.)+.055*flash);
float windup=smoothstep(4.18,5.03,age)-smoothstep(5.03,5.48,age);
float swing=smoothstep(5.02,5.72,age)-smoothstep(10.43,11.91,age);
float recover=smoothstep(5.73,6.72,age)-smoothstep(10.43,11.91,age);
float bend=smoothstep(5.02,5.32,age)-smoothstep(5.32,5.68,age);
float tilt=-1.29*windup+2.38*swing-.44*bend;
tilt=lerp(tilt,.24+.11*sin(t*5.),smoothstep(5.48,5.98,age));
float shrink=.42*smoothstep(4.24,5.05,age)-.31*smoothstep(5.54,6.12,age);
float scaleWind=(.08+.92*spread+.048*flash)*(1.-shrink);
float spin=3.65*t+.17*sin(t*2.1);
float blast=exp(-max(0.,hit)*7.2)*smoothstep(-.04,.02,hit);
float home=1.-smoothstep(5.39,6.02,age);
"""
LOCAL = "float3 p=m.stage(BasePos-Pivot);\n"
EYE = "float3 eye=m.stage(EyePos-Pivot);\n"
TILT = """
q.xy=m.turn(q.xy,sin(t*1.55)*.045);
q.yz=m.turn(q.yz,.032+.022*sin(2.*t)+tilt);
q*=scaleWind;
q.y+=lift;
"""
OUTPUT = "return m.ue(q-p);"

WEAVER = LOCAL + """
float f=SeedUV.y*SeedUV.y;
float a=p.x*10.-t*6.5+p.y*4.;
float lean=smoothstep(.85,1.48,p.y)*(1.-smoothstep(1.63,2.14,p.y));
float3 q=p;
q.y+=f*((.13*sin(a)+.051*cos(a*1.3+t*2.))*(.38+.62*spread)-.39*(1.-spread));
q.z+=f*(.16*sin(a*.57+t*2.)-.09)*(.38+.62*spread);
q.xy+=lean*float2(.007*sin(t*2.),.006*cos(t*2.6));
float bone=round(JointUV.x);
if(bone==3.) q.yz=float2(1.79,.05)+m.turn(q.yz-float2(1.79,.05),-.47*windup-.44*bend+.12*swing);
if(bone==2. || bone==3.) q.yz=float2(1.447,.022)+m.turn(q.yz-float2(1.447,.022),-.61*windup+1.79*swing-.14*recover);
if(bone==4.) q.yz=float2(1.367,-.063)+m.turn(q.yz-float2(1.367,-.063),-.72*windup+1.32*swing-.77*recover);
if(bone>0.) {
    q.yz=float2(.975,0)+m.turn(q.yz-float2(.975,0),-.21*windup+.47*swing-.34*recover);
    q.xz=m.turn(q.xz,.39*windup-.38*swing+.24*recover);
}
""" + OUTPUT

TOON = LOCAL + EYE + """
float3 n=normalize(m.stage(ShadeN));
float3 tint=float3(WindUV,SeedUV.x);
float3 toBall=float3(-.265,2.83+lift,.04)-p;
float power=(charge+.21*flash)*home*saturate(dot(n,normalize(toBall)));
float key=dot(n,normalize(float3(-.51,.73,.62)));
float rim=1.-saturate(dot(n,normalize(eye-p)));
float3 shade=lerp(float3(.45,.54,.71),float3(.97,.99,1.),smoothstep(.06,.13,key));
shade+=.18*smoothstep(.68,.73,key);
float stitch=abs(abs(HemUV.x-.5)-.41);
float3 c=lerp(tint,float3(1.,.68,.28),1.-smoothstep(.011,.039,stitch))*shade;
c+=float3(.02,.2,.27)*power*power*power*(.79-.55*tint.g);
c+=float3(.24,.63,.81)*rim*rim*rim*power;
c+=float3(.015,.15,.25)*exp(-3.*max(0.,length(toBall)-.52))*charge*home;
c+=float3(.18,.47,.62)*blast*saturate(n.z+.25);
c+=float3(.19,.36,.52)*smoothstep(.47,.53,dot(n,float3(.66,.33,-.66)))*rim*rim*rim;
return m.rgb(c)*lerp(1.,.18,smoothstep(.88,1.,rim));
"""

HEART = LOCAL + "float3 q=p*scaleBall; q.y+=lift; " + OUTPUT
PLASMA = LOCAL + EYE + """
float n=saturate(dot(normalize(p),normalize(eye-p*scaleBall-float3(0,lift,0))));
p=normalize(p);
p.xy=m.turn(p.xy,-t*1.8-n*3.);
float eddy=m.fbm(p*3.1+float3(0,t*.7,0));
p.zy=m.turn(p.zy,-eddy*2.-t*.65);
float twist=m.fbm(p*6.5+t*.38);
float mist=smoothstep(.22,.83,eddy*.43+twist*.57);
float bands=abs(sin(16.*twist+8.*eddy+t*1.3));
float3 col=lerp(float3(.005,.12,.39),float3(.015,.83,1.05),mist);
col+=float3(.08,.36,.38)*pow(bands,12.)*mist;
col+=float3(.15,.75,.7)*(1.-n)*(1.-n)+float3(.21,.59,.61)*pow(n,6.);
col+=float3(.67,.77,.56)*pow(n,24.)+float3(.49,.82,.94)*pow(n,72.);
return m.rgb(col+flash*float3(.29,.35,.27))*1.35;
"""

ROTOR = LOCAL + "float3 q=p; q.xz=m.turn(p.xz,-spin);" + TILT + OUTPUT
BLADE = EYE + """
float u=WindUV.x, v=cos(6.2831853*WindUV.y), i=SeedUV.x;
float x=t*1.75;
float w=v+.2*sin(u*7.+v*2.-x*2.+i)+.1*cos(19.*u-x*4.+i);
float veil=m.fbm(float3(u*3.-x,w*3.2,.32*x+i));
float grain=m.noise3(float3(u*12.-2.*x,(w+.67*veil)*29.,i+x));
float smoke=smoothstep(.31,.83,veil)+.49*smoothstep(.65,.96,grain)*smoothstep(.25,.64,veil);
float rim=pow(abs(v),6.);
float ridge=pow(saturate(1.-abs(v-.7-.16*sin(u*5.+x))),30.);
float hot=smoothstep(.57,1.,u)+.36*exp(-u*5.);
float3 col=lerp(float3(.21,.51,.8),float3(.98,1.,1.),.17+smoke*.65+hot*.49);
col+=float3(.46,.4,.39)*(rim+ridge*.39)+float3(.02,.27,.25)*(1.-smoothstep(.12,.39,u));
float clearance=length(cross(normalize(m.stage(WorldPos-EyePos)),eye-float3(0,lift,0)));
float alpha=(.21+.43*smoke+rim*.68+hot*.4+ridge*.18)*smoothstep(.29,.61,clearance);
return float4(m.rgb(col+flash*.3)*1.4,saturate(alpha*smoothstep(.02,.5,spread)));
"""

SKY = """
float3 d=normalize(m.stage(WorldPos-EyePos));
float h=max(0.,d.y);
float3 c=lerp(float3(.008,.025,.07),float3(.28,.59,.69),exp(-6.2*h));
float3 p=d*float3(4,8,4);
p.xz=m.turn(p.xz,-.19*sin(p.y*.6)); p.x-=t*.028;
float n=m.fbm(p+float3(0,0,2)); p.y+=n*1.5;
float mist=m.fbm(p*float3(1.35,3.4,1.35)+2.*n);
float clouds=smoothstep(.38,.76,n*.67+mist*.33);
c*=1.-clouds*.52;
c+=float3(.37,.79,1.)*blast;
float cirrus=m.noise3(p*float3(11,42,9)+6.4*mist);
c+=float3(.081,.178,.25)*smoothstep(.43,.76,mist)*(1.-clouds)*(.7+.55*cirrus);
c+=float3(.01,.045,.067)*n;
return m.rgb(c*(.32+.68*smoothstep(-.56,-.05,d.y)));
"""

RIDGES = LOCAL + """
float layer=WindUV.x;
float3 n=normalize(m.stage(ShadeN));
float light=smoothstep(.22,.9,dot(n,float3(-.88,.42,.1)));
float h=p.y/length(p.xz);
float bands=m.fbm(p*float3(.2,.9,.2));
float detail=m.fbm(p*float3(1.9,1.1,1.9)+2.*bands);
float fog=smoothstep(-.1,.125,.112-h-.048*layer+.123*(bands-.5));
float3 c=lerp(float3(.017,.042,.08),float3(.116,.256,.333),1.-layer*.5);
c+=float3(.078,.135,.15)*light*detail*detail;
c*=.76+.43*detail;
c=lerp(c,float3(.23,.46,.56)-layer*.056,fog*.82);
c+=float3(.058,.12,.14)*smoothstep(.48,.74,bands)*fog;
return m.rgb(c*(smoothstep(-.43,-.08,h)*.81+.19));
"""

SLATE = LOCAL + """
float d=length(p.xz);
float3 n=normalize(m.stage(ShadeN));
float light=saturate(dot(normalize(float3(-.265,2.83+lift,.04)-p),n));
float grain=m.fbm(p*float3(9.,11.,18.));
float3 c=float3(.025,.043,.081)+float3(.12,.146,.165)*saturate(dot(n,float3(-.64,.43,-.51)));
c+=float3(.14,.32,.38)*light*(.18+charge*home+flash)/(1.6+d*d*.84);
float targetDistance=length(m.stage(WorldPos).xz-float2(0,18));
float wave=exp(-abs(targetDistance-hit*6.4)*2.1)*step(0.,hit);
c+=float3(.2,.68,.91)*(blast*2.5+wave*.89+smoothstep(.1,.7,hit)*(1.-smoothstep(1.2,2.34,hit)))*saturate(1.-targetDistance/12.);
c+=float3(.062,.097,.138)*(.35+grain)*saturate(n.y);
float scar=abs(sin(atan2(p.z,p.x)*8.+grain*3.4+targetDistance*.8));
c+=float3(.09,.55,.86)*smoothstep(.18,1.12,hit)*(1.-smoothstep(2.51,3.46,hit))*exp(-.28*targetDistance)*pow(scar,14.);
c*=(.54+grain*.93)*WindUV.x*(1.-smoothstep(3.1,6.2,d)*.74);
float shade=exp(-d*d*3.)+exp(-length(p.xz-float2(.61,-.13))*9.)+exp(-length(p.xz-float2(-.62,.23))*9.);
return m.rgb(c*(1.-saturate(shade*.93)));
"""

# Values are (surface, world position offset, blend mode).
LAYERS = {
    "Weaver": (TOON, WEAVER, "opaque"),
    "Heart": (PLASMA, HEART, "opaque"),
    "Pinwheel": (BLADE, ROTOR, "glass"),
    "Sky": (SKY, "", "opaque"),
    "Ridges": (RIDGES, "", "opaque"),
    "Slate": (SLATE, "", "opaque"),
}

SEEDS = """
float i=round(SeedUV.x), family=round(SeedUV.y);
float3 s=frac((i+1.)*float3(.327,.713,.4371));
float h=frac((i+1.)*.5893);
float u=WindUV.x, v=WindUV.y*2.-1.;
"""


def ribbon(path, width, move):
    # Sample the same path twice to define a tangent. Cross it with the
    # viewing direction so even the near-vertical filaments have a width.
    return LOCAL + EYE + SEEDS + """
float3 q=0, first=0;
[unroll] for(int j=0;j<2;j++) {
    u=WindUV.x+.001*(1-j);
""" + path + move + """
    if(j==0) first=q;
}
float3 tangent=first-q;
float3 across=cross(eye-q,tangent);
across*=rsqrt(max(1e-14,dot(across,across)));
float taper=sqrt(saturate(sin(u*3.14159265)));
q+=across*v*taper*(.38+.86*s.x*s.x)*(""" + width + """);
""" + OUTPUT


THREADS = ribbon("""
    float a=i*2.4+t*(2.+s.x*4.)+u*(.72+3.3*s.y);
    float r=.458+.04*s.z+.014*sin(a*4.+i)+.012*sin(t*4.+i);
    if(family>.5) {
        a=i*5.3+t*(3.+s.x*1.3)+u*(1.1+3.2*s.y);
        r=.48+s.z*.14-.055*u;
    }
    q=float3(cos(a),sin(a),.12*sin(a*3.+i))*r;
    q.xz=m.turn(q.xz,-i*3.78-t*(h-.5)*2.);
    q.yz=m.turn(q.yz,-i*1.74-t*1.3);
    q*=scaleBall;
    q.y+=lift;
""", "(.024-.006*family)*charge", "")

WAKE = ribbon("""
    float a=i*2.4-t*(1.65+h*1.8)+u*(.44+s.x*2.15);
    float r=1.28+s.y*1.2-u*.15;
    float y=(.06+.34*s.z)*sin(a+i+t*.96)+.105*(h-.5);
    if(family==1.) {
        a=i*1.5707963+(1.-u)*(.6+s.x*1.36)-spin;
        r=2.265-.48*(1.-u)*(1.-u)+.085*(s.y-.5);
        y=(1.-u)*.14*(s.z-.5);
    }
    if(family==2.) {
        a=i*2.4+u*(.51+1.02*s.y)-t*(2.4+s.x);
        r=1.26+s.y*.75+.4*frac(s.z+t*.79)-u*.24;
        y=.31*sin(a+i+t)*s.x;
    }
    q=float3(cos(a)*r,y,sin(a)*r);
""", "family==2.?.13:.029", TILT)

GROUND = ribbon("""
    float life=frac(s.z+t*.55);
    float a=i*2.4-t*(1.25+h*1.9)+u*(.64+s.x*1.76);
    float r=.68+s.y*1.37+life*.95-u*.32;
    float y=.03+life*life*(.32+.68*s.x)+sin(a*2.+t)*.13+u*.09;
    if(family==1.) {
        a=i*2.4-t*(1.5+h*2.5)+u*(.4+s.x*1.7);
        life=frac(s.z+t*.25);
        r=.68+.74*s.y+.45*life;
        y=.18+2.25*life+u*.44;
    }
    if(family==2.) {
        life=frac(s.z+t*.44);
        a=i*2.4+u*(.51+1.02*s.y)-t*(.85+s.x);
        r=1.04+s.y+life-u*.42;
        y=.045+(.35+s.x*.48)*life*life+.16*cos(a*2.+i+t);
    }
    q=float3(cos(a)*r,y,sin(a)*r);
""", "family==2.?.155:(family==1.?.023:.051)", "")

LINE = SEEDS + """
float k=.27*pow(saturate(1.-abs(v)),1.68)+.76*exp(-v*v*28.);
float strength=k*saturate(sin(u*3.14159))*(.42+.66*s.y);
"""
THREAD_LIGHT = LINE + """
float3 c=lerp(float3(3.,5.4,6.),float3(.24,1.79,2.45),family);
return float4(c,strength*charge);
"""


def streaks(ground):
    timing = ("float fade=sin(frac(s.z+t*(family==2.?.44:(family==1.?.25:.55)))*3.14159);"
              if ground else "float fade=family==2.?sin(frac(s.z+t*.79)*3.14159):1.;")
    factor = ".58*home" if ground else ".95"
    return LINE + timing + """
if(family==2.) {
    float f=m.noise3(float3(u*6.+t*2.,v*2.,i+t*.43));
    float w=m.noise3(float3(u*18.+t*4.,v*9.+f*4.,i));
    strength=smoothstep(.38,.78,f*.59+w*.41)*sin(u*3.14159)*saturate(1.-abs(v+.33*(f-.5)));
}
return float4(float3(.44,.77,1.19),saturate(strength*fade*spread*(1.+flash*.6)*""" + factor + """));
"""

CARD = """
float3 aim=normalize(eye-q);
float3 right=normalize(cross(float3(0,1,.00001),aim));
float3 up=cross(aim,right);
q+=right*corner.x+up*corner.y;
""" + OUTPUT
GLOW = LOCAL + EYE + """
float3 q=float3(0,lift,0);
float2 corner=(WindUV*2.-1.)*1.85*scaleBall;
""" + CARD
HALO = """
float r=saturate(1.-length(WindUV*2.-1.));
return float4(.006,.33,.65,pow(r,4.)*charge*(1.+flash));
"""

MOTES = LOCAL + EYE + SEEDS + """
float phase=frac(t*(.21+.38*s.y)+s.z);
float a=s.x*6.283-t*(1.+s.y);
float r=.74+3.8*s.y;
float3 q=float3(cos(a)*r,phase*(3.5+s.x),sin(a)*r);
if(s.y<.33) {
    r=.29+phase*phase*(1.+s.y*4.);
    q=float3(-.265,2.83+lift,.04)+float3(cos(2.*a)*r,(s.z-.5)*.96,sin(2.*a)*r)*charge;
}
float2 corner=(WindUV*2.-1.)*(.005+.023*s.x*s.x);
""" + CARD
SPARKS = SEEDS + """
float phase=frac(t*(.21+.38*s.y)+s.z);
float2 st=WindUV*2.-1.;
float r=dot(st,st);
float3 c=s.y>.33 && s.x<.33?float3(1.92,.56,.07):float3(.45,1.39,2.);
return float4(c,(exp(-3.*r)*.22+exp(-13.*r))*sin(phase*3.14159)*(s.y<.33?charge:spread)*home);
"""

DUST_SEED = """
float i=round(SeedUV.x);
float3 s=frac((i+1.)*float3(.712,.419,.85));
float life=frac(s.y+t*(.39+.28*s.x));
float a=i*2.4-t*.46-life*.67;
float r=1.12+s.z*.75+life*1.29;
float3 q=float3(cos(a)*r,life*life*(.16+.52*s.x)-.027,sin(a)*r);
"""
DUST = LOCAL + EYE + DUST_SEED + """
float2 corner=(WindUV*2.-1.)*float2(.79,.44)*(.36+.8*life)*(.62+s.y);
""" + CARD
SMOKE = EYE + DUST_SEED + """
float back=smoothstep(-1.3,.5,-dot(normalize(eye.xz),q.xz));
float density=spread*home*(.18+.65*back)*sin(3.14159*life);
float2 st=WindUV*2.-1.;
st.x+=st.y*.25;
float n=m.fbm(float3(st*float2(2.4,2.)+float2(life*2.6,-life),i+life*.85));
float alpha=smoothstep(.17,.64,1.-length(st)+(n-.56)*1.23);
float3 c=lerp(float3(.23,.34,.47),float3(.81,.92,1.),saturate(.24+.6*st.y+.58*n));
return float4(m.rgb(c),alpha*density*.58);
"""

DEBRIS = LOCAL + EYE + SEEDS + """
float speed=.52+s.x*.68;
float phase=frac(t*speed*.37+s.z);
float a=i*2.4-t*speed;
float r=.78+1.81*s.y+phase*.9;
float3 q=float3(cos(a)*r,0.,sin(a)*r);
float low=smoothstep(.05,1.1,q.z)*(1.-smoothstep(.42,1.35,abs(q.x)));
float fall=sin(phase*3.14159);
q.y=(family==1.?2.62:.25+h)*fall*spread*(1.-.84*low);
float size=family==1.?.03+h*.047:.008+h*h*.047;
float2 corner=(WindUV*2.-1.)*size*min(1.,fall*5.)*spread;
corner.y*=.63+.3*sin(a*3.);
corner=m.turn(corner,t*speed*3.+i);
""" + CARD
SHARDS = SEEDS + """
float2 st=WindUV*2.-1.;
float d=family==1.?abs(st.y-.19*st.x)+.53*st.x*st.x:abs(st.x)*.63+abs(st.y)*.85;
float alpha=1.-smoothstep(.48,.57,d);
float3 leaf=lerp(float3(.51,.55,.075),float3(.96,.31,.045),s.x);
float3 rock=lerp(float3(.036,.055,.093),float3(.2,.27,.38),step(.2,st.y+st.x*.47));
return float4(m.rgb(family==1.?leaf*(.65+.38*h):rock),alpha*spread*home);
"""

LAYERS.update({
    "Threads": (THREAD_LIGHT, THREADS, "add"),
    "Wake": (streaks(False), WAKE, "add"),
    "Pressure": (streaks(True), GROUND, "add"),
    "Glow": (HALO, GLOW, "add"),
    "Motes": (SPARKS, MOTES, "add"),
    "Debris": (SHARDS, DEBRIS, "glass"),
    "Dust": (SMOKE, DUST, "glass"),
})
