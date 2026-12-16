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
gold += (0.63 * glint + 0.29 * rim) * float3(1.0, 0.88, 0.53);
float3 lacquer = float3(0.022, 0.012, 0.052)
               + (0.12 * band + 0.49 * glint + 0.38 * rim) * float3(0.23, 0.15, 0.42);

// The two packed images use window coordinates in the original material.
float2 starUV = ScreenUV.xy * 5.0;
float3 stars = Texture2DSample(StarTex, StarTexSampler, starUV).rgb;
float3 spark = Texture2DSample(SparkTex, SparkTexSampler, starUV).rgb;
float3 sky = float3(0.008, 0.004, 0.025) + stars + float3(0.72, 1.22, 2.35) * spark;
float3 tracery = float3(0.49, 0.31, 1.85);
float3 glow = lerp(float3(0.29, 0.135, 1.08), float3(0.81, 0.53, 2.27),
                   saturate(GlowUV.x * 1.68));
if (region < 1.0) return gold;
if (region < 2.0) return tracery;
if (region < 3.0) return lacquer;
if (region < 4.0) return sky;
return glow;
