// UE adaptation of JONN_WW_SHADER_1.4.blend, for the Lynae PMX material order.
// Rest is in reference-pose cm. The PMX lacks HET, HM, HN and LD channels.
float3 N = normalize(SurfaceNormal);
float3 V = normalize(ViewDirection);
float3 L = normalize(KeyDirection);
float3 H = normalize(L + V);
float facing = saturate(dot(N, V));
float fresnel = 1 - facing;
float light = dot(N, L);
// The amber concourse and cool train windows form two soft opposing edge lights.
float3 paint = pow(max(Albedo, 0.0001), 1.075);
float3 windowColor = lerp(float3(1.0, 0.27, 0.32), float3(0.08, 0.69, 1.0),
                          smoothstep(-0.45, 0.35, N.y));
float backLight = smoothstep(-0.35, 0.61, N.z + abs(N.y) * 0.62);
float halo = smoothstep(0.34, 0.85, fresnel) * (0.25 + 0.75 * backLight);
float3 edgeLight = windowColor * halo;
Brightness *= 0.76;
float3 shade = ShadowTint;
float3 highlight = 0;
float edgeWeight = 1;
float height = saturate(Rest.z / 169.5);

if (Slot == 0)
{
    // faceLogic: project key into the head plane, mirror by side and remap
    // the forward cosine. A cheek/jaw contour replaces the face atlas lookup.
    float2 key = normalize(LocalKey.xy);
    float front = pow(min(0.999, 0.5 + key.x * 0.5), pow(0.75, 3));
    float side = key.y >= 0 ? 1 : -1;
    float cheek = -side * Rest.y / 7.5;
    float jaw = saturate((151.2 - Rest.z) / 4.5);
    float contour = 0.53 + 0.49 * cheek + 0.13 * jaw;
    float lit = smoothstep(contour - 0.026, contour + 0.026, front);
    float fringe = smoothstep(155.25, 158.9, Rest.z + cheek * cheek * 1.7);
    float3 skin = lerp(float3(0.78,0.47,0.62), float3(1.12,0.96,0.94), lit);
    skin *= lerp(1.0, float3(0.85,0.68,0.78), fringe);
    return Brightness * (paint * skin + float3(0.031,0.012,0.02) + 0.19 * edgeLight);
}
if (Slot == 8 || Slot == 9)
{
    // eyeParallax: project the incoming vector onto tangent and bitangent.
    // Limit travel to the iris interior to keep adjacent atlas tiles out.
    float3 tangent = normalize(StrandTangent);
    float2 incoming = float2(dot(V,tangent),dot(V,cross(N,tangent)));
    float iris = 1 - smoothstep(0.6,1.35,abs(Rest.z-154.85));
    float2 offset = 0.175 * incoming * iris * EyeDepth;
    float3 eye = Texture2DSampleGrad(IrisMap,IrisMapSampler,UV-offset,ddx(UV),ddy(UV)).rgb;
    float glow = 1 - smoothstep(153.7,155.6,Rest.z);
    return Brightness * (eye * (0.88 + glow * 1.32) + glow * float3(0.008,0.023,0.065));
}
if (Slot <= 10 || Slot == 44)
    return paint * (Slot == 10 ? 2.2 : 1.15);

if (Slot == 11 || Slot == 12)
{
    // WuWa Anisotropy: camera offset, lifted edges, asymmetric band falloff,
    // streak modulation and a cool lower lobe. Use paint variation for HM.
    float arc = Rest.z + 0.033 * Rest.y * Rest.y + Rest.x * 0.26;
    float strand = dot(paint,float3(0.3,0.6,0.1));
    float crest = 161.3 + 2.8 * V.z + fresnel * fresnel * 1.65;
    float delta = arc - crest + 1.65 * (strand - 0.5);
    float upper = 1 - smoothstep(0.35, 1.3, delta);
    float lower = smoothstep(-2.1,-0.28,delta);
    float ribbon = upper * lower * smoothstep(0.04,0.68,strand);
    float3 T = normalize(StrandTangent);
    float along = dot(normalize(cross(N,T)), H);
    float glint = pow(saturate(1 - along * along), 22);
    float litSide = smoothstep(-0.25,0.55,light);
    highlight = lerp(float3(0.32,0.42,0.66),float3(1.0,0.85,0.59),upper);
    highlight *= HairGloss * (1.28 * ribbon + 0.35 * glint) * (0.23 + 0.77 * litSide);
    shade = float3(0.45,0.37,0.67);
    paint *= lerp(float3(0.32,1.13,1.30),float3(1.14,0.98,0.89),smoothstep(0.48,0.96,height));
}
else if (Slot == 23 || Slot == 36)
{
    shade = float3(0.82,0.51,0.64);
    paint *= float3(1.08,1.01,1.025);
    edgeWeight = 0.34;
}
else
{
    bool polished = Slot == 19 || Slot == 32 || Slot >= 38;
    float gloss = saturate(dot(N,H));
    highlight = polished ? 0.85 * smoothstep(0.92,0.99,gloss) : 0.058 * pow(gloss,12);
    paint *= lerp(float3(0.76,0.86,1.08),float3(1.09,1.04,1.11),height);
}

float feather = max(0.038,fwidth(light));
float lit = smoothstep(Threshold-feather,Threshold+feather,light);
float3 base = paint * lerp(shade,float3(1.1,1.04,1.01),lit);
float strong = smoothstep(0.56,0.89,fresnel) * smoothstep(-0.2,0.35,light);
float weak = pow(fresnel,3) * 0.37;
float3 rim = edgeWeight * (strong * float3(0.38,0.26,0.16) + weak * RimTint + 0.77 * edgeLight);
float outline = 1 - smoothstep(0.016,0.095,facing);
return Brightness * lerp(base + highlight + rim,paint * float3(0.26,0.18,0.36),outline);
