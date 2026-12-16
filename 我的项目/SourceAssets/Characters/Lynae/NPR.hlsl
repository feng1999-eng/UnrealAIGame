// UE Custom expression shared by the station and Lynae material instances.
// Slot follows the original PMX material order. Negative values select scenery.
float3 N = normalize(SurfaceNormal);
float3 V = normalize(ViewDirection);
float3 L = normalize(KeyDirection);
float3 paint = pow(max(Albedo, 0.0), 0.91);
float facing = saturate(dot(N,V));
float diffuse = dot(N,L);

if (Slot < 0)
{
    // Cool ambient fill and warm pools beneath the station lights.
    float pool = pow(saturate(0.5 + 0.5 * cos(Rest.x * 0.011)), 3);
    float3 fill = float3(0.42, 0.53, 0.69) + float3(0.32, 0.27, 0.21) * pool;
    float glow = smoothstep(0.55, 0.95, max(paint.r, max(paint.g, paint.b)));
    float3 surface = paint * (fill + 0.15 * diffuse + glow * 0.48);
    // Soft contact under the posed character, in station-local centimetres.
    float2 offset = Rest.xy - FootPosition.xy;
    float2 cast = float2(dot(offset, float2(-0.75, 0.66)), dot(offset, float2(0.66, 0.75)));
    float2 ellipse = (cast - float2(19,0)) / float2(49,21);
    float contact = exp(-dot(ellipse, ellipse) * 1.5);
    float2 heel = float2(offset.x, abs(offset.y) - 8.0) / float2(12,5);
    float density = 0.52 * contact + 0.49 * exp(-dot(heel,heel));
    surface *= 1 - saturate(density) * saturate(1 - abs(Rest.z - FootPosition.z) / 6);
    float haze = smoothstep(180, 2450, CameraDistance);
    return Brightness * lerp(surface + float3(0.009,0.013,0.024), float3(0.15,0.23,0.32), haze * 0.65);
}

float height = saturate(Rest.z / 169.5);
float3 shade = ShadowTint;
float3 specular = 0;
float rim = smoothstep(0.46, 0.88, 1 - facing);
float ink = 1 - smoothstep(0.045, 0.145, facing);
float gloss = saturate(dot(N, normalize(L + V)));
if (Slot == 0)
{
    // Reference-space cheek and jaw contours avoid triangular nose shadows.
    float cheek = Rest.y / 7.5;
    float jaw = saturate((151.0 - Rest.z) / 4.0);
    diffuse = dot(normalize(float3(1, 1.35 * cheek, -jaw)), normalize(LocalKey));
    float bangs = smoothstep(155.4, 159.5, Rest.z + 1.5 * abs(cheek));
    paint *= lerp(float3(1.02,1,1.03),float3(0.89,0.69,0.78),bangs);
    shade = float3(0.88,0.69,0.78);
    rim *= 0.18;
    ink *= 0.32;
}
else if (Slot <= 10 || Slot == 44)
{
    if (Slot == 8 || Slot == 9)
        paint *= lerp(1.55, 0.78, smoothstep(153.5, 156.1, Rest.z));
    return paint * Brightness * 1.16;
}
else if (Slot <= 12)
{
    float arc = Rest.z + 0.032 * Rest.y * Rest.y + Rest.x * 0.24;
    float flicker = 0.24 * sin(UV.x * 92 + UV.y * 25);
    float ribbon = 1 - smoothstep(0.35, 1.8, abs(arc - 161.4 + flicker));
    specular = float3(0.31,0.32,0.39) * (0.66 * ribbon + 0.36 * pow(gloss,16));
    specular *= smoothstep(-0.2,0.65,diffuse);
    shade = float3(0.56,0.51,0.77);
    paint *= lerp(float3(0.79,0.88,1.12),float3(1.06,1.01,1.03),height);
}
else if (Slot == 23 || Slot == 36)
{
    shade = float3(0.87,0.64,0.72);
    rim *= 0.32;
    paint *= float3(1.03,0.99,1.02);
}
else
{
    bool polished = Slot == 19 || Slot == 32 || Slot >= 38;
    specular = polished ? pow(gloss,32) * 0.54 : pow(gloss,12) * 0.04;
    paint *= lerp(float3(0.85,0.85,1.02),float3(1.07,1.02,1.04),height);
}
float width = max(0.045, fwidth(diffuse));
float light = smoothstep(Threshold - width, Threshold + width, diffuse);
float3 base = paint * lerp(shade,float3(1.05,1,0.99),light);
float3 edge = RimTint * rim * smoothstep(-0.28,0.6,diffuse);
return Brightness * 1.25 * lerp(base + edge + specular, paint * float3(0.32,0.23,0.39), ink);
