// M_MistsplitterReforged, unlit Custom node. UV0 selects the original Blender
// surface. UV1.x carries the baked procedural emission ramp from the source.
float region = floor(UV.x * 5.0);
float3 N = normalize(ShadeN);
float3 V = normalize(ViewDir);
float3 R = reflect(-V, N);
float rim = pow(1.0 - saturate(dot(N, V)), 3.0);
float light = dot(N, normalize(float3(-0.34, 0.52, 0.81)));
float band = smoothstep(-0.13, 0.13, light);
float glint = smoothstep(0.47, 0.59, R.z) + 0.35 * smoothstep(0.86, 0.96, -R.y);
float3 gold = lerp(float3(0.29, 0.147, 0.069), float3(0.86, 0.57, 0.211), band);
gold += (0.98 * glint + 0.51 * rim) * float3(1.0, 0.83, 0.43);
gold += float3(0.06, 0.35, 0.59) * smoothstep(0.61, 0.94, R.y);
float3 lacquer = float3(0.022, 0.012, 0.052)
               + (0.12 * band + 0.49 * glint + 0.38 * rim) * float3(0.23, 0.15, 0.42);

// The two packed images use window coordinates in the original material.
float2 starUV = ScreenUV.xy * 4.35 + Seconds * float2(0.012, -0.021);
float3 stars = Texture2DSample(StarTex, StarTexSampler, starUV).rgb;
float3 spark = Texture2DSample(SparkTex, SparkTexSampler, starUV).rgb;
float sweep = pow(saturate(0.5 + 0.5 * cos(6.283185 * UV.y + 2.45 * Seconds)), 14.0);
float3 sky = float3(0.024, 0.006, 0.065) + stars + float3(1.12, 1.86, 3.15) * spark;
float3 tracery = float3(0.51, 0.16, 2.35) + float3(0.47, 0.38, 0.98) * sweep;
float3 glow = lerp(float3(0.22, 0.055, 1.20), float3(0.92, 0.33, 3.38),
                   saturate(GlowUV.x * 1.60));
glow += (0.74 * sweep + 0.58 * rim) * float3(0.48, 0.83, 1.47);
if (region < 1.0) return gold;
if (region < 2.0) return tracery;
if (region < 3.0) return lacquer;
if (region < 4.0) return sky;
return glow;
