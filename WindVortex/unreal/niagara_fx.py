"""Renderer shading and Niagara particle expressions. Unreal units are cm."""
from math import tau

# A single stable seed per particle, provided by Initialize Particle.
R = "Particles.MaterialRandom"
A = "Particles.Age"
L = "Particles.NormalizedAge"
T = "Emitter.Age"
ST = """
float2 uv=WindUV*2.-1.;
float x=abs(uv.x);
float y=abs(uv.y);
float soft=sin(3.141592*saturate(Life));
"""

# Ribbon U runs head to tail. Symmetric tapers keep both ends soft during a seek.
LACE = """
float u=saturate(WindUV.x);
float a=abs(WindUV.y*2.-1.);
float k=pow(max(0.,sin(3.14159*u)),.65);
float f=exp(-a*a*8.)+.9*exp(-a*a*100.);
float fringe=exp(-pow(abs(a-.54-.12*sin(15.*u+t*5.))*21.,2.));
"""
MATERIALS = {
    "Induction": ("ribbons", "add", LACE + """
        float strength=smoothstep(.05,.75,age)*(1.-smoothstep(3.82,5.12,age));
        float3 tint=lerp(float3(.025,.36,.72),float3(.52,1.47,2.2),1.-a);
        return float4(tint,k*(.35*f+.24*fringe)*strength);
    """),
    "ArcSeed": ("sprites", "add", ST + """
        float arc=exp(-x*x*24.)*max(0.,1.-y*y);
        float dotLight=exp(-dot(uv,uv*float2(15,76)));
        float strength=smoothstep(.02,.6,age)*(1.-smoothstep(5.16,5.88,age))+smoothstep(1.41,1.61,hit);
        float3 tint=lerp(float3(.13,.76,1.57),float3(.82,1.87,2.4),Grain);
        return float4(tint,(arc+.78*dotLight)*soft*strength);
    """),
}


def orbit(r, theta, height):
    return f"float3(({r})*cos({theta}), ({r})*sin({theta}), {height})"


async def Infusion(ns):
    # Local-space helical ribbons converge above the hand, then pull tight.
    for i in range(3):
        angle = f"{i*tau/3:.5f} - {T}*3.25 - {L}*{5.45+i*.41:.2f}"
        radius = f"11.0 + 191.0*{L} + 23.0*sin({L}*3.14159)"
        height = f"-10.0 - {L}*{173.+i*26.} - 36.0*(1.0-saturate({T}))"
        await ns.emit("Helix"+str(i+1), "Induction", .69, rate=94,
                      update=dict(Position=orbit(radius, angle, height),
                                  RibbonWidth=f"3.0 + 14.5*sin(3.14159*{L})"), order=i)

    # Velocity drives the renderer's long axis along each streamline.
    angle = f"6.283185*{R} - {L}*4.7 - {T}*1.34"
    radius = f"24.0 + (1.0 - {L})*(128.0+88.0*frac({R}*21.65))"
    height = f"(-240.0 + 341.0*frac({R}*13.6))*(1.0-{L})"
    await ns.emit("Infall", "ArcSeed", .84, rate=166, aligned=True, order=3, update=dict(
        Position=orbit(radius, angle, height),
        Velocity=f"float3(sin({angle}), -cos({angle}), 0.17)",
        SpriteSize=f"float2(1.4+3.0*{R}, 7.0+24.0*frac({R}*31.0))"))


MATERIALS.update({
    "VaporCord": ("ribbons", "add", LACE + """
        float fade=smoothstep(5.42,5.63,age)*(1.-smoothstep(-.06,.31,hit));
        float3 tint=lerp(float3(.035,.49,1.03),float3(.51,1.36,1.52),f*.42);
        float w=exp(-a*a*2.3)*.12;
        return float4(tint*(f+.55*fringe+w),fade*k);
    """),
    "Scintilla": ("sprites", "add", ST + """
        float w=exp(-x*x*11.)*(1.-y*y);
        float3 tint=lerp(float3(.07,.46,1.2),float3(.64,1.54,2.41),Grain);
        float fade=smoothstep(5.4,5.64,age)*(1.-smoothstep(0.,.28,hit));
        return float4(tint,w*fade*soft);
    """),
    "WakeMist": ("sprites", "add", ST + """
        float edge=max(0.,1.-dot(uv,uv));
        float w=m.noise3(float3(uv*float2(3.,7.),Grain*9.+Life));
        float fade=smoothstep(5.45,5.73,age)*(1.-smoothstep(-.1,.33,hit));
        float3 tint=lerp(float3(.03,.36,.76),float3(.25,.69,1.04),w);
        return float4(tint,fade*w*soft*edge*edge*.5);
    """),
})


async def Slipstream(ns):
    # Every vertex is born in world space. Older vertices stay behind the moving actor.
    for i, (radius, life, width) in enumerate([(17, .54, 41), (57, .46, 16), (57, .44, 17),
                                               (90, .33, 8), (90, .31, 8)]):
        phase = f"{T}*{8.65 if i<3 else -10.5} + {i*3.141593:.6f}"
        offset = f"float3(0.0,{radius}.0*cos({phase}),{radius}.0*sin({phase}))"
        await ns.emit("Filament"+str(i+1), "VaporCord", life, rate=110, offset=offset,
                      update=dict(RibbonWidth=f"{width}.0*(1.0-{L}*.8)"), order=i)
    await ns.emit("SlipFog", "WakeMist", .56, rate=43, order=-1,
                  offset=f"float3(0.0, 34.0*cos(19.0*{T}), 34.0*sin(19.0*{T}))",
                  update=dict(SpriteSize=f"float2(181.0,78.0+92.0*{L})",
                              SpriteRotation=f"12.0*sin({R}*6.28)"))
    await ns.emit("ShedLight", "Scintilla", .39, rate=287, order=6, aligned=True,
                  offset=f"float3(0.0, 122.0*sin(41.6*{T}), 114.0*cos(38.1*{T})*sin(13.7*{T}))",
                  update=dict(Velocity="float3(1.0,0.0,0.04)",
                              SpriteSize=f"float2(1.6+3.3*{R}, 12.0+74.0*{R}*{R})"))


MATERIALS["StormEye"] = ("mesh_particles", "glass", """
    float3 d=normalize(WorldPos-CenterWS);
    float f=saturate(abs(dot(d,normalize(EyePos-WorldPos))));
    float rim=pow(1.-f,3.8);
    d.xy=m.turn(d.xy,hit*2.6+2.2*d.z);
    float cells=m.fbm(3.9*d+float3(0,0,hit*.71));
    float lines=m.noise3(d*float3(5.,5.,25.)+cells*3.+hit*1.8);
    float rifts=pow(abs(sin(cells*21.+lines*3.+hit*4.)),15.);
    float veil=smoothstep(.53,.81,lines);
    float core=pow(f,16.);
    float pulse=.68+.32*sin(22.*hit);
    float fade=smoothstep(1.35,2.48,hit);
    float3 cold=lerp(float3(.001,.009,.052),float3(.008,.16,.56),cells*cells);
    float3 c=cold+float3(.08,.49,.98)*(veil*.72+rifts*.39+rim*1.72);
    c+=float3(1.,1.51,1.98)*core*pulse;
    c+=float3(1.83,2.69,3.62)*blast;
    float alpha=saturate(.84+.14*lines+rim+core)*(1.-fade);
    alpha*=smoothstep(fade*.95,.22+fade*.95,cells+.1);
    return float4(c,alpha);
""")


async def Tempest(ns):
    # Mesh scale/rise are particle attributes so Niagara owns the expanding volume.
    grow = f"(1.0-pow(1.0-saturate({A}*1.74),3.0))"
    decay = f"saturate(({A}-1.42)*.89)"
    r = f"(.24+{grow}*(3.78+.19*sin(22.0*{A}))+.78*{decay})/.45"
    await ns.emit("PressureDome", "StormEye", 2.56, burst=1, order=0,
                  update=dict(Position=f"float3(0.0,0.0,107.0*{grow}+78.0*{decay})",
                              Scale=f"float3(1.0,1.0,1.0)*({r})"))

    await impact_particles(ns)


MATERIALS.update({
    "SplitAir": ("sprites", "add", ST + """
        float body=exp(-x*x*17.)*(1.-y*y);
        float flare=exp(-26.*abs(uv.y+.34)-x*x*2.);
        float3 light=lerp(float3(.065,.52,1.04),float3(.68,2.6,3.5),Grain);
        float envelope=smoothstep(.0,.07,Life)*(1.-smoothstep(.31,1.,Life));
        return float4(light,envelope*(body+flare)*.81);
    """),
    "Splinter": ("sprites", "glass", ST + """
        float2 p=uv;
        float edge=abs(p.x+.22*p.y)+.37*abs(p.y);
        float face=max(edge-.75,abs(p.y-.17*p.x)-.8);
        float3 col=lerp(float3(.004,.011,.023),float3(.026,.059,.107),
                        step(.13,p.y-.57*p.x));
        float rim=smoothstep(-.2,.0,face)*saturate(.37-.48*p.x-.3*p.y);
        col+=float3(.12,.59,1.11)*rim*(1.-Life);
        return float4(col,(1.-smoothstep(-.11,.04,face))*(1.-smoothstep(.68,.97,Life)));
    """),
    "Embers": ("sprites", "add", ST + """
        float k=saturate(1.-x-.54*y);
        float hot=step(.77,Grain);
        float3 tint=lerp(float3(.29,1.29,2.2),float3(2.66,.81,.11),hot);
        return float4(tint,k*soft*(.72+.28*sin(19.*Life+Grain*7.)));
    """),
    "Billow": ("sprites", "glass", ST + """
        float3 p=float3(uv*1.8+float2(.32,-.8)*Life,Grain*13.+Life*.66);
        float cloud=m.noise3(p)*.63+m.noise3(p*2.41)*.26+m.noise3(p*5.02)*.11;
        float r=dot(uv,uv);
        float edge=saturate(1.-r);
        float w=smoothstep(.04,.77,edge+(cloud-.57)*1.12)*saturate(edge*3.);
        float envelope=smoothstep(0.,.096,Life)*(1.-smoothstep(.38,1.,Life));
        float3 col=lerp(float3(.028,.062,.113),float3(.42,.63,.8),
                        saturate(.26+.46*cloud-.42*uv.y));
        col+=float3(.045,.32,.56)*(1.-smoothstep(.14,.57,Life))*smoothstep(.4,.7,cloud);
        return float4(col,w*envelope*.56);
    """),
    "Shear": ("sprites", "add", ST + """
        float kink=abs(uv.x-.51*(uv.y*uv.y-.3));
        float g=pow(saturate(1.-uv.y*uv.y),2.);
        float edge=exp(-kink*kink*88.)*.75+exp(-kink*kink*4.)*.27;
        float3 tint=lerp(float3(.014,.24,.69),float3(.34,1.08,1.76),Grain);
        return float4(tint,edge*g*soft*soft*.82);
    """)
})


async def impact_particles(ns):
    # Fast ion front followed by stone, low rolling dust and the returning wind.
    az = f"(6.283185*{R})"
    slope = f"(1.97*frac({R}*117.2)-.61)"
    reach = f"(164.0+{A}*(980.0+1400.0*frac({R}*53.1)))"
    await ns.emit("SonicFront", "SplitAir", .63, burst=176, delay=.032, aligned=True, order=5,
                  update=dict(Position=orbit(reach, az, f"43.0+{slope}*{reach}"),
                              Velocity=orbit("1.0", az, slope),
                              SpriteSize=f"float2(6.0+18.0*{R},132.0+240.0*frac({R}*11.71))"))
    speed = f"(170.0+450.0*frac({R}*71.35))"
    height = f"({A}*(390.0+710.0*frac({R}*39.6)-490.0*{A}))"
    length = f"(7.0+42.0*pow(frac({R}*81.7),4.0))"
    await ns.emit("Shale", "Splinter", 2.43, burst=113, delay=.076, order=6,
                  update=dict(Position=orbit(f"80.0+{A}*{speed}", az, height),
                              SpriteRotation=f"{R}*360.0 + {A}*(630.0*frac({R}*14.1)-315.0)",
                              SpriteSize=f"float2(.73,1.0)*{length}"))
    w = f"({az}+{A}*(1.66+frac({R}*37.7)))"
    speed = f"(342.0+920.0*frac({R}*71.35))"
    height = f"(9.0+{A}*(790.0*frac({R}*39.6)-149.0*{A}))"
    await ns.emit("Afterglow", "Embers", 1.91, burst=286, delay=.106, aligned=True, order=7,
                  update=dict(Position=orbit(f"92.0+{speed}*(1.0-exp(-{A}*1.72))",w,height),
                              Velocity=orbit("1.0", f"{w}+1.24", f".9-{A}"),
                              SpriteSize=f"float2(2.1+6.4*{R},8.0+32.0*frac({R}*21.17))"))
    az = f"(6.283185*{R}+{A}*.23)"
    radial = f"135.0+(422.0+365.0*frac({R}*57.43))*(1.0-exp(-{A}*2.7))"
    height = f"-151.0+{A}*(11.0+58.0*frac({R}*38.7))"
    scale = f"(89.0+166.0*{A})*(.63+.49*frac({R}*42.6))"
    await ns.emit("RollingDust", "Billow", 3.05, burst=62, delay=.068, order=2,
                  update=dict(Position=orbit(radial,az,height),
                              SpriteRotation=f"46.0*{R}-23.0",
                              SpriteSize=f"float2(1.33,.84)*{scale}"))
    angle = f"({az}+{A}*3.9)"
    radial = f"372.0 + frac({R}*32.48)*240.0 + 130.0*{A}"
    height = f"(-158.0+{L}*(401.0+215.0*frac({R}*142.6)))"
    await ns.emit("WindScythes", "Shear", 1.69, burst=93, delay=.25, aligned=True, order=4,
                  update=dict(Position=orbit(radial,angle,height),
                              Velocity=orbit("1.0",f"{angle}+1.57",".23"),
                              SpriteSize=f"float2(35.0+48.0*{R}, 180.0+175.0*frac({R}*24.0))"))
    # As the shell tears open, small cold fragments escape along its surface.
    angle = f"(6.283185*{R}+{A}*1.81)"
    latitude = f"(2.08*frac({R}*71.35)-.62)"
    radial = f"cos({latitude})*(389.0+{A}*(114.0+219.0*frac({R}*11.32)))"
    height = f"134.0+sin({latitude})*409.0+{A}*(167.0-148.0*{A})"
    await ns.emit("LastGust", "ArcSeed", 1.51, burst=247, delay=1.56, aligned=True, order=8,
                  update=dict(Position=orbit(radial, angle, height),
                              Velocity=orbit("1.0",f"{angle}+1.31",f".4-.66*{A}"),
                              SpriteSize=f"float2(2.3+4.1*{R},6.0+36.0*frac({R}*97.2))"))
