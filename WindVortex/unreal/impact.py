"""Travel streaks, impact volume, rotating wind shells and stone breakup."""


def effects(shader):
    local, eye = shader["LOCAL"], shader["EYE"]
    seeds, output = shader["SEEDS"], shader["OUTPUT"]
    sphere = """
    float life=saturate(hit*1.74);
    float grow=1.-pow(1.-life,3.);
    float dissipate=smoothstep(1.42,2.54,hit);
    float radius=.24+grow*3.78+.19*sin(hit*22.)*grow+.78*dissipate;
    float rise=1.07*grow+.78*dissipate;
    float visible=smoothstep(-.024,.078,hit)*(1.-dissipate);
    """
    dome = local + sphere + """
    float3 q=p*(radius/.45);
    q.y+=rise;
    """ + output
    shell = local + eye + sphere + """
    float3 d=normalize(p);
    float f=abs(dot(d,normalize(eye-float3(0,rise,0)-d*radius)));
    float facing=saturate(f);
    float fresnel=pow(1.-facing,1.8);
    d.xz=m.turn(d.xz,hit*3.1+d.y*1.4);
    float n=m.fbm(d*3.8+hit*.8);
    float ripples=m.fbm(d*float3(6,17,6)+n*3.+hit*1.7);
    float bands=smoothstep(.56,.82,ripples);
    float sparks=pow(abs(sin(n*21.+ripples*12.+hit*5.)),14.);
    float blaze=pow(facing,16.);
    float3 c=lerp(float3(.003,.036,.14),float3(.02,.47,1.03),n*n);
    c+=float3(.22,.91,1.33)*(bands+sparks*.15+fresnel*2.8);
    c+=float3(.049,.62,1.17)*pow(facing,4.)+blaze*float3(1.27,2.78,3.1);
    c+=float3(2.1,3.4,4.)*blast;
    float alpha=visible*saturate(.35+.37*ripples+fresnel+.24*blaze);
    alpha*=smoothstep(dissipate*.86,dissipate*.86+.21,n+.1);
    return float4(c,alpha);
    """
    shock = shader["ribbon"]("""
        float life=saturate(hit*1.74);
        float grow=1.-pow(1.-life,3.);
        float tail=smoothstep(1.42,2.54,hit);
        float a=i*2.4+hit*(2.5+s.x*5.)+u*(.68+3.96*s.y);
        float r=(.24+grow*3.78+.19*sin(hit*22.)*grow+.78*tail)*(.94+.29*s.z);
        q=float3(cos(a)*r,sin(a)*r,.18*sin(3.*a+i));
        q.xz=m.turn(q.xz,i*3.13+hit*.45);
        q.yz=m.turn(q.yz,i*4.646+hit*1.32);
        q.y+=1.07*grow+.78*tail;
        if(family==1.) {
            a=6.283185*u+i+hit*2.;
            r=.2+max(0.,hit-.045*i)*(6.87-1.3*s.x);
            q=float3(cos(a)*r,.069*i-1.32+.055*sin(a*4.),sin(a)*r);
        }
        if(family==2.) {
            a=6.283185*u+3.*i-hit*4.;
            r=3.87*grow+1.94*s.x+tail*2.;
            float height=-1.36+3.6*frac(h+hit*.62);
            q=float3(cos(a)*r,height+.3*sin(a*2.+hit),sin(a)*r);
        }
    """, "family==0.?.132:(family==1.?.28:.31)", "")
    wind = shader["LINE"] + sphere + """
    float3 c=float3(.66,1.5,2.2);
    if(family==1.) {
        float phase=hit-.045*i;
        visible=smoothstep(0.,.11,phase)*(1.-smoothstep(.66,1.64,phase));
        strength=k*(.67+.31*sin(18.*u+i));
        c=float3(.49,1.98,3.1);
    }
    if(family==2.) {
        float w=m.fbm(float3(u*22.+hit*3.,v*2.,i+hit));
        strength=saturate(.77-abs(v))*smoothstep(.35,.73,w)*sin(3.14159*frac(h+hit*.62))*sin(3.14159*u);
    }
    return float4(c,visible*strength);
    """

    # The trail samples earlier points of the same flight, so its tail
    # catches the front after contact instead of cutting off at the target.
    trail = shader["ribbon"]("""
        float trailAge=age-u*(.21+.27*s.y);
        float phase=saturate((trailAge-5.48)/1.46);
        float3 start=float3(.16933,1.46723,1.56676);
        float a=i*2.4+u*1.12+age*5.;
        q=lerp(start,float3(0.,1.52,18.),phase*(.8+.2*phase));
        q.xy+=float2(-.45,.61)*sin(3.14159*phase);
        q.xy+=float2(cos(a),sin(a))*(.12+1.21*s.z)*(1.-.67*u);
    """, ".051", "")
    trail_light = shader["LINE"] + """
    float dt=age-u*(.21+.27*s.y);
    return float4(.24,.94,1.67,strength*smoothstep(5.46,5.65,dt)*(1.-smoothstep(6.8,6.97,dt)));
    """

    pieces = seeds + """
    float phase=max(0.,hit-.21*s.z);
    float a=i*2.39996;
    float3 radial=float3(cos(a),0,sin(a));
    """
    debris = local + eye + pieces + """
    float r=(1.+phase*(7.+14.*s.y));
    float3 ray=normalize(radial+float3(0.,s.z*2.1-.65,0.));
    float3 q=ray*r;
    float2 corner=WindUV*2.-1.;
    if(family==0.) {
        float3 side=normalize(cross(eye-q,ray));
        q+=corner.x*(.27+1.39*s.x)*ray+corner.y*.041*side;
        return m.ue(q-p);
    }
    if(family==1.) {
        q=radial*(.24+phase*(1.54+s.x*4.));
        q.y=(3.+s.y*7.)*phase-4.9*phase*phase;
        corner=m.turn(corner,i+phase*5.)*(.035+.161*h*h);
    } else {
        q=radial*(1.+s.y*2.3+5.1*(1.-exp(-phase*1.47)));
        q.y=-1.48+phase*(.15+.47*s.x);
        corner*=float2(2.1,1.31)*(.36+.45*phase);
    }
    """ + shader["CARD"]
    sparks = pieces + """
    float2 st=WindUV*2.-1.;
    float k=smoothstep(0.,.072,phase);
    if(family==0.) {
        float beam=exp(-st.y*st.y*12.)*(1.-abs(st.x));
        return float4(.84,3.9,5.6,k*beam*(1.-smoothstep(.18,.63,phase)));
    }
    if(family==1.) {
        float alpha=1.-smoothstep(.72,.79,abs(st.x+.28*st.y)+.76*abs(st.y));
        float3 c=lerp(float3(.009,.018,.037),float3(.068,.14,.21),step(.13,st.y-.3*st.x));
        return float4(c,k*alpha*(1.-smoothstep(1.35,2.35,phase)));
    }
    float n=m.fbm(float3(st*2.4+float2(phase*.44,-phase*.52),i+phase*.74));
    float alpha=smoothstep(.17,.62,1.-length(st)+(n-.56)*1.32);
    float3 c=lerp(float3(.071,.124,.17),float3(.52,.73,.87),saturate(.14+.5*n+.45*st.y));
    return float4(c,k*alpha*.46*(1.-smoothstep(.96,3.12,phase)));
    """

    fracture = local + """
    float i=WindUV.x,h=WindUV.y;
    float3 s=frac((i+1.)*float3(.327,.713,.4371));
    float a=max(0.,hit-s.y*.12);
    float3 center=float3(SeedUV.x,h*.5,-SeedUV.y);
    float3 q=p-center;
    q.yz=m.turn(q.yz,a*6.7*s.z);
    q.xz=m.turn(q.xz,-a*5.1*s.y);
    q*=1.-smoothstep(.06,.71,a)*.94;
    q+=center;
    q.xz+=normalize(center.xz)*a*(1.56+s.x*4.3);
    q.y+=a*(3.+s.y*5.)-4.9*a*a;
    q.y=max(-3.,q.y);
    return m.ue(q-p);
    """
    rock = local + """
    float3 n=normalize(m.stage(ShadeN));
    float h=WindUV.y;
    float3 c=lerp(float3(.043,.067,.112),float3(.19,.28,.35),saturate(dot(n,float3(-.64,.51,-.32))));
    c*=.65+.72*m.fbm(7.*p);
    c+=float3(.09,.22,.34)*smoothstep(.81,1.,p.y/h);
    c+=float3(.2,.8,1.)*(blast+.23*smoothstep(6.35,6.94,age));
    return m.rgb(c);
    """
    return {"Burst": (shell,dome,"glass"), "Shock": (wind,shock,"add"),
            "Trail": (trail_light,trail,"add"), "Cairn": (rock,fracture,"opaque"),
            "Ejecta": (sparks,debris,"glass")}
