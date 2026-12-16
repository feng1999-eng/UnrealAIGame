#include "WindStage.h"
#include "WindDrawing.h"

#include "Camera/CameraComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

using namespace WindDrawing;

namespace
{
constexpr uint32 White = 0xffffff;
constexpr uint32 Ice = 0xc9f7ff;
constexpr uint32 Sky = 0x77d6ff;

double Seed(int32 Index)
{
    return Fract(FMath::Sin(18.45 + Index * 77.43) * 16635.73);
}

// Port of the tapered strokes in wind-fx/effect.js. The two edges narrow
// independently of simulation rate and the seed never depends on tick order.
struct FInk : FBatch
{
    template<typename FCurve>
    void Stroke(int32 Segments, FCurve Curve, double Width, uint32 RGB, double Alpha)
    {
        if (Alpha <= 0. || Width <= 0.)
        {
            return;
        }
        FColor Color = Tint(RGB, Alpha);
        FVector2D P = Curve(0.);
        for (int32 I = 0; I <= Segments; ++I)
        {
            const double U = double(I) / Segments;
            const FVector2D Next = Curve(double(I + 1) / Segments);
            const FVector2D Direction = (Next - P).GetSafeNormal();
            const double Radius = Width * .5 * FMath::Pow(FMath::Max(0., FMath::Sin(UE_DOUBLE_PI * U)), .68);
            const FVector2D Perp = FVector2D(-Direction.Y, Direction.X) * Radius;
            const int32 J = Points.Num();
            Points.Emplace(0., P.X + Perp.X, P.Y + Perp.Y);
            Points.Emplace(0., P.X - Perp.X, P.Y - Perp.Y);
            Colors.Append({Color, Color});
            UVs.Append({{U, 0.}, {U, 1.}});
            if (I > 0)
            {
                Triangles.Append({J - 2, J - 1, J, J - 1, J + 1, J});
            }
            P = Next;
        }
    }

    void Arc(double Offset, double RX, double RY, double Start, double Sweep,
             double Width, uint32 RGB, double Alpha, double Tilt, double Growth)
    {
        const double C = FMath::Cos(Tilt), S = FMath::Sin(Tilt);
        Stroke(36, [=](double U)
        {
            const double Angle = Start + Sweep * U;
            const double X = RX * FMath::Cos(Angle) * (1. + U * Growth);
            const double Y = RY * FMath::Sin(Angle) * (1. + U * Growth);
            return FVector2D(X * C - Y * S, Offset + Y * C + X * S);
        }, Width, RGB, Alpha);
    }
};

struct FWindState
{
    double Time, SinceHit, Travel, Roll, Tilt, Size, Windup, Power, Length;
    double Spin, CoreRadius, Blast, FullRadius, Fade, Normalizer, Width, Height;

    explicit FWindState(double T)
    {
        Time = T;
        SinceHit = T - Hit;
        Travel = FMath::Clamp((T - Release) / (Hit - Release), 0., 1.);
        Roll = .17 * FMath::Sin(T * 3.4) - .21 * Travel;
        Tilt = .50 + .19 * FMath::Sin(T * 2.95);
        Size = 475 - 175 * Smooth(2.67, 3.48, T) + 54 * FMath::Sin(Travel * UE_DOUBLE_PI);
        const double Radius = Size * .173 * (.57 + .43 * Smooth(0, .7, T)) * Smooth(.005, .53, T);
        Windup = Smooth(.47, 1.29, T);
        Power = Smooth(.58, 1.28, T) * (1 - Smooth(-.01, .075, SinceHit));
        Length = (.3 + .7 * Smooth(.53, 1.47, T) + .1 * FMath::Sin(Smooth(.85, 1.36, T) * UE_DOUBLE_PI))
               * (1 + .048 * FMath::Sin(T * 42));
        Spin = 2.4 * T + 9.4 * (T - .80) * Windup + Travel * 6.9;
        CoreRadius = Radius * (1 + .055 * FMath::Sin(T * 28)) * (1 - .24 * Smooth(-.11, 0, SinceHit));
        Blast = Smooth(0, .18, SinceHit) * (1 - Smooth(.97, 1.52, SinceHit));
        const double Disperse = Smooth(.91, 1.48, SinceHit);
        FullRadius = CoreRadius + 264 * FMath::Pow(Smooth(.013, .36, SinceHit), .48) + Disperse * 33;
        Fade = Smooth(0, .17, T) * (1 - Disperse);
        Normalizer = FMath::Max(Size, FullRadius * 1.47);
        Width = Normalizer * 2.74;
        Height = 2 * FMath::Max(FullRadius * 1.63, Size * 1.36 * (Tilt + FMath::Abs(Roll) + .055));
    }

    void SetUniforms(UMaterialInstanceDynamic* Mat) const
    {
        Mat->SetVectorParameterValue(TEXT("Phase"), FLinearColor(Time, Spin, Tilt));
        Mat->SetVectorParameterValue(TEXT("Profile"), FLinearColor(Roll, Power, Length * Size / Normalizer));
        Mat->SetVectorParameterValue(TEXT("Impact"), FLinearColor(FMath::Max(.001, FullRadius / Normalizer), Blast, Fade));
        Mat->SetVectorParameterValue(TEXT("Bounds"), FLinearColor(Width / Normalizer, Height / Normalizer, 0));
    }

    void Condense(FInk& Back, FInk& Front, FInk& Currents) const
    {
        const double Charge = Smooth(0., .54, Time);
        for (int32 I = 0; I < 22; ++I)
        {
            const double A = Seed(I) * 2 * UE_DOUBLE_PI + Spin * .42;
            const double Q = Fract(Time * 1.72 + I * .15);
            const double D = 42 + (1 - Q) * (275 + 130 * Seed(I));
            const double Opacity = FMath::Sin(Q * UE_DOUBLE_PI) * Charge * (1 - Windup);
            Back.Arc(0, D, D * .58, A, 3, 1 + 7 * Seed(I + 2), White, Opacity, I * 1.79, -.75);
        }
        for (int32 I = 0; I < 41; ++I)
        {
            const double Q = Fract(Time * (1.9 + Seed(I)) + Seed(I * 9));
            const double D = (.38 + .71 * Seed(I + 1)) * Size * Length;
            const double A = Spin * .81 + I * 2.4;
            const double Span = .46 + Seed(61 + I) * 1.84;
            FInk& Pass = FMath::Sin(A + Span * .5) < 0 ? Front : Back;
            Pass.Arc((Seed(716 + I) - .5) * 42, D, D * Tilt, A, Span,
                     1 + Seed(I * 4 + 6) * (I % 6 ? 4 : 15), I % 8 ? White : Ice,
                     FMath::Sin(Q * UE_DOUBLE_PI) * Power * (I % 5 ? .58 : .91), Roll, .16);
        }
        for (int32 I = 0; I < 25; ++I)
        {
            const double A = Spin * .55 + I * 2.4;
            const double Q = Fract(Time * 2.1 + Seed(I * 3));
            const double D = Size * (.39 + Seed(277 + I) * .63);
            const double H = (I % 2 ? -1 : 1) * (48 + Seed(I + 5) * 80);
            Currents.Stroke(28, [&](double U)
            {
                const double V = A + U * 1.8;
                const double R = D * (.48 + U * .66);
                return FVector2D(R * FMath::Cos(V), R * (FMath::Sin(V) * Tilt +
                                 FMath::Sin(Roll) * FMath::Cos(V)) + H * U * U);
            }, I % 4 ? 2 : 9, White, Power * FMath::Sin(Q * UE_DOUBLE_PI) * .57);
        }
        for (int32 I = 0; I < 16; ++I)
        {
            const double D = CoreRadius * (1.03 + .19 * Seed(I));
            const double A = I * 2.4 - Time * (4 + 9 * Seed(I + 71));
            Front.Arc(0, D, D * (.55 + .42 * Seed(I * 10)), A, .91 + Seed(I + 8) * 2.9,
                      .9 + Seed(I) * 3.8, I % 7 ? White : Sky, .81 * Fade, I * .94, .19);
        }
    }

    void Flight(FInk& Back) const
    {
        const double Move = Smooth(0, .36, Travel) * (1 - Smooth(-.08, .05, SinceHit));
        for (int32 I = 0; I < 41; ++I)
        {
            const double H = Seed(I + 200) * 2 - 1;
            const double Reach = (215 + Seed(I + 14) * 438) * Move;
            const double Slope = FMath::Sin(Time * 6 + I) * .21;
            Back.Stroke(18, [&](double U)
            {
                const double Flutter = FMath::Sin(I * 4 + U * 7 - Time * 16) * 65;
                return FVector2D(-Reach * U, H * 128 + U * (H * 130 + Flutter + Slope * Reach));
            }, I % 7 ? 1.5 + Seed(I) * 4 : 17, White, Move * (.23 + .55 * Seed(I)));
        }
    }

    void Burst(FInk& Back, FInk& Front) const
    {
        for (int32 I = 0; I < 49; ++I)
        {
            const double A = Time * (I % 2 ? 4 : -6) + I * 2.4;
            const double D = FullRadius * (1 + .38 * Seed(I));
            const double W = Seed(I * 3 + 5);
            const double Opacity = Blast * FMath::Sin(UE_DOUBLE_PI * Fract(Time * 2.2 + Seed(I)));
            FInk& Pass = I % 3 ? Back : Front;
            Pass.Arc(0, D, D * (I % 2 ? .31 : .76), A, 1.7 + Seed(I + 2) * 1.5, 2 + W * W * 33,
                     I % 7 ? White : Ice, Opacity, FMath::Sin(I * 4.2) * .63, .23);
        }
        const double Flash = Smooth(0, .12, SinceHit);
        for (int32 I = 0; I < 165; ++I)
        {
            const double Q = FMath::Clamp(SinceHit / (.18 + Seed(I) * .49), 0., 1.);
            const double R = FullRadius * (.76 + Q * .84);
            const FVector2D Axis(FMath::Cos(I * 2.4), FMath::Sin(I * 2.4));
            Front.Stroke(2, [&](double U)
            {
                return Axis * R + Axis * FVector2D(76 + 78 * Seed(I), 109.) * U;
            }, I % 6 ? 2 : 9, White, (1 - Q) * Flash);
        }
        for (int32 I = 0; I < 19; ++I)
        {
            const double Q = FMath::Clamp((SinceHit - .85) / (.73 + .9 * Seed(I)), 0., 1.);
            const double D = FullRadius + FMath::Sqrt(Q) * 214;
            Front.Arc(0, D, D * .63, Time * 5 + I, 1.55, 1 + 15 * Seed(I + 18), White,
                      .47 * FMath::Sin(UE_DOUBLE_PI * Q), I * 2.4, .24);
        }
    }
};
}

void AWindStage::DrawWind(double Seconds, const FVector& Center)
{
    RenderWind(Seconds, Center, Lens->GetComponentQuat(), [this](FName N){ return Layer(N); },
               Shader, Sheet, bUseAtlas, bShowEffect, false);
}

void WindDrawing::RenderWind(double Seconds, const FVector& Center, FQuat Facing,
                TFunctionRef<UProceduralMeshComponent*(FName)> Layer,
                UMaterialInstanceDynamic* Shader, UMaterialInstanceDynamic* Sheet,
                bool bUseAtlas, bool bShowEffect, bool bWorldTrail, double WorldScale)
{
    const bool Visible = bShowEffect && Seconds < Duration;
    const double Unit = WorldScale * Cm * (.019 + .002 * Smooth(2.85, 3.52, Seconds));
    const FTransform Vortex(Facing, Center, FVector(Unit));
    for (const TCHAR* Name : { TEXT("Currents"), TEXT("BackInk"), TEXT("FrontInk"), TEXT("Haze"),
                               TEXT("Gleam"), TEXT("Hot"), TEXT("Spiral") })
    {
        UProceduralMeshComponent* Mesh = Layer(Name);
        Mesh->SetWorldTransform(Vortex);
        if (!Visible || bUseAtlas) { Mesh->SetVisibility(false); }
    }
    if (!Visible) { return; }

    FBatch Core;
    UProceduralMeshComponent* Spiral = Layer("Spiral");
    if (bUseAtlas && Sheet)
    {
        Sheet->SetScalarParameterValue(TEXT("TimeSec"), Seconds);
        Spiral->SetMaterial(0, Sheet);
        Core.Billboard(1440., 1440.);
        Core.Submit(Spiral);
        return;
    }

    FWindState State(Seconds);
    // The playable cast has independent 3D vanes, retain only the core and burst.
    if (bWorldTrail) { State.Power = 0.; }
    if (Shader)
    {
        Spiral->SetMaterial(0, Shader);
        State.SetUniforms(Shader);
    }
    if (State.Fade > 0)
    {
        Core.Billboard(State.Width, State.Height);
    }
    Core.Submit(Spiral);

    auto Glow = [&Layer](FName Name, double W, double H, FLinearColor Color, double Strength)
    {
        FBatch Halo;
        if (Strength > 0. && W > 0. && H > 0.)
        {
            Color.A = Strength;
            Halo.Billboard(W, H, Color.ToFColor(false));
        }
        Halo.Submit(Layer(Name));
    };
    const double R = State.FullRadius;
    const double Flash = FMath::Sin(Smooth(.14, .72, Seconds) * UE_DOUBLE_PI);
    Glow("Haze", FMath::Min(1340., R * 10), FMath::Min(1280., R * 8), FLinearColor(.26f, .69f, 1.f), .63 * State.Fade);
    const double HotSize = FMath::Min(1340., R * 4.3);
    Glow("Hot", HotSize, HotSize, FLinearColor(.26f, .62f, 1.f), (.05 + .07 * Flash) * State.Fade);
    Glow("Gleam", FMath::Min(1360., State.Normalizer * 2.9), R * 1.4,
         FLinearColor(.48f, .86f, 1.f), .06 * State.Power + .12 * State.Blast);

    FInk Currents, Back, Front;
    if (State.SinceHit < .1) { State.Condense(Back, Front, Currents); }
    if (!bWorldTrail && State.Travel > 0 && State.SinceHit < .08) { State.Flight(Back); }
    if (State.SinceHit >= 0.) { State.Burst(Back, Front); }
    Currents.Submit(Layer("Currents"), false);
    Back.Submit(Layer("BackInk"), false);
    Front.Submit(Layer("FrontInk"), false);
}