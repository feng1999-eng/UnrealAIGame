// Surface is the original station material slot. The last two slots are the train.
int id = (int)round(Surface);
float3 p = WorldPos.xyz;
float3 tex = saturate(Paint);
float high = max(tex.r, max(tex.g, tex.b));
float low = min(tex.r, min(tex.g, tex.b));
float chroma = high - low;
float signal = smoothstep(0.045, 0.32, chroma);
float orange = smoothstep(0.08, 0.34, tex.r - tex.b);
float white = smoothstep(0.28, 0.82, high);
float3 base = lerp(dot(tex, float3(0.21, 0.71, 0.08)).xxx, tex, 1.14);
base = max(0.009, base) * float3(0.78, 0.85, 0.98);
float3 warm = float3(1.0, 0.39, 0.085);
float3 ice = float3(0.18, 0.76, 1.0);
float3 ink = float3(0.022, 0.032, 0.070);
float3 emission = 0.0;
Rough = 0.48;
Metal = 0.08;

if (id == 23 || id == 0 || (p.z < 2.0 && p.z > -6.0 && abs(p.y) < 897))
{
    // An uneven polish keeps the reflected lights soft on the ceramic tiles.
    float detail = sin(p.x * 0.047 + sin(p.y * 0.124)) * cos(p.y * 0.036);
    base *= id == 23 ? float3(0.33, 0.42, 0.56) : float3(0.72, 0.81, 0.92);
    Rough = id == 0 ? 0.36 : 0.139 + 0.038 * detail + 0.035 * high;
    Metal = id == 23 ? 0.26 : 0.12;
    if (id == 9) emission += warm * orange * 0.66;
}
else if (id == 45 || id == 46)
{
    Rough = 0.255;
    Metal = 0.42;
    float window = smoothstep(0.20, 0.44, low) * (1.0 - smoothstep(0.11, 0.27, chroma));
    emission += tex * float3(0.48, 1.31, 1.95) * window;
    emission += warm * orange * 1.68;
}
else if (id == 4 || id == 6 || id == 11 || id == 21 || id == 39)
{
    Rough = id == 39 ? 0.16 : 0.30;
    Metal = 0.38;
    emission += warm * orange * (id == 11 ? 1.9 : 0.55);
    if (id == 4)
    {
        float edge = 1.0 - smoothstep(1.0, 2.8, abs(p.z - 111.0));
        emission += ice * edge * 3.1;
    }
    if (id == 11)
    {
        float band = 1.0 - smoothstep(0.6, 1.7, abs(p.z - 360.0));
        emission += warm * band * 3.5;
    }
}
else if (id == 25 || id == 29 || id == 3 || id == 32 || id == 1)
{
    // Preserve text legibility on the wayfinding boards.
    emission = tex * (0.32 + 1.17 * white + 1.28 * signal);
    Rough = 0.36;
}
else if (id == 5 || id == 30 || id == 37 || id == 42 || id == 43)
{
    emission = tex * (0.38 + 1.62 * signal + 0.84 * white);
    Rough = 0.27;
}
else if (id == 15 || id == 28)
{
    float panel = smoothstep(0.10, 0.31, high);
    if (id == 15 && p.z > 390.0 && p.z < 430.0) panel = max(panel, 0.7);
    emission = lerp(ice, float3(1.0, 0.65, 0.38), step(0.0, -p.y)) * panel * 4.4;
}
else if (id == 9 || id == 16 || id == 41)
{
    emission = tex * (0.16 + 1.8 * signal);
    Metal = 0.34;
    Rough = 0.26;
}
// A low, cool fill preserves the painted textures beyond the local lights.
Radiance = emission + base * float3(0.095, 0.16, 0.29) + ink * 0.15;
return saturate(base);
