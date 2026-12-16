// UE Custom node. The graph supplies the PMX slot as a compile-time constant.
// Rest is the interpolated reference pose in centimetres, with +X facing forward.
float3 N = normalize(SurfaceNormal);
float3 V = normalize(ViewDirection);
float3 L = normalize(KeyDirection);
float facing = saturate(dot(N, V));
float light = dot(N, L);
float height = saturate(Rest.z / 156.0);
// Preserve painted dark details through the filmic toe.
float3 color = pow(max(Albedo, 0.0), 0.86);
float3 shade = ShadowTint;
float3 sheen = 0;
float edge = smoothstep(0.48, 0.85, 1.0 - facing);
float outline = 1.0 - smoothstep(0.06, 0.18, facing);

if (Slot == 0)
{
    // A smooth proxy keeps the light boundary off the nose and mouth triangles.
    float cheek = Rest.y / 8.7;
    float jaw = saturate((132.0 - Rest.z) / 5.0);
    float3 face = normalize(float3(1.0, cheek * 1.4, -jaw));
    light = dot(face, normalize(LocalKey)) - 0.04;
    float fringe = smoothstep(137.0, 141.0, Rest.z + abs(cheek) * 2.3);
    color *= lerp(float3(1.02, 1.01, 1.06), float3(0.85, 0.74, 0.83), fringe);
    shade = float3(0.88, 0.72, 0.81);
    outline *= 0.3;
    edge *= 0.24;
}
else if (Slot <= 9)
{
    // Eyelashes, brows and lips retain the artist's line weight.
    if (Slot == 3)
    {
        float iris = smoothstep(133.8, 136.8, Rest.z);
        color *= lerp(float3(1.65, 1.32, 1.16), float3(0.76, 0.65, 0.8), iris);
    }
    return color * Brightness;
}
else if (Slot == 10)
{
    float arc = Rest.z + 0.029 * Rest.y * Rest.y + 0.32 * Rest.x;
    float streak = sin(46.0 * UV.x + 6.0 * UV.y) * 0.32;
    float band = 1.0 - smoothstep(0.3, 1.35, abs(arc - 144.2 + streak));
    float gloss = pow(saturate(dot(N, normalize(L + V))), 12.0);
    sheen = float3(0.17, 0.105, 0.13) * (band * 0.62 + gloss * 0.45);
    sheen *= smoothstep(-0.1, 0.6, light);
    color *= lerp(float3(1.27, 0.85, 1.05), float3(1.0, 0.94, 1.12), height);
}
else if (Slot == 20)
{
    shade = float3(0.9, 0.7, 0.76);
    color *= float3(1.01, 1.0, 1.04);
    edge *= 0.38;
}
else
{
    float gloss = saturate(dot(N, normalize(L + V)));
    float metal = (Slot == 15 || Slot == 16) ? 1.0 : 0.0;
    sheen = lerp(0.018, 0.42, metal) * pow(gloss, lerp(10.0, 36.0, metal));
    color *= lerp(float3(0.83, 0.82, 0.95), float3(1.12, 1.02, 1.04), height);
    color += float3(0.018, 0.019, 0.033);
}

float width = max(0.035, fwidth(light));
float lit = smoothstep(Threshold - width, Threshold + width, light);
float3 diffuse = color * lerp(shade, float3(1.05, 1.0, 0.99), lit);
float3 rim = RimTint * edge * smoothstep(-0.26, 0.66, light);
float3 ink = color * float3(0.28, 0.17, 0.26);
return Brightness * lerp(diffuse + sheen + rim, ink, outline);
