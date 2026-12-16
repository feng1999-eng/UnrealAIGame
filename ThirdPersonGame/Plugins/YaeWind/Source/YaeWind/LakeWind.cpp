#include "YaeLakeCharacter.h"
#include "WindDrawing.h"

#include "Camera/CameraComponent.h"
#include "Components/AudioComponent.h"
#include "Engine/World.h"
#include "Sound/SoundWave.h"
#include "Kismet/GameplayStatics.h"
#include "Components/SkeletalMeshComponent.h"
#include "Materials/MaterialInstanceDynamic.h"

using namespace WindDrawing;

namespace
{
double Random01(int32 I)
{
    return Fract(FMath::Sin(71.7*I + 14.)*4523.83);
}

// Extrude a tapered strip on a world-space curve, keeping the visible edge
// perpendicular to the eye ray. Rotating the camera changes the silhouette.
template<class Curve>
void WindStrip(FBatch& Batch, const FVector& Eye, int32 Steps, double Width, FColor Color, Curve Sample)
{
    FVector P = Sample(0.);
    for (int32 I = 0; I <= Steps; ++I)
    {
        const double U = double(I)/Steps;
        const FVector Next = Sample(U+1./Steps);
        const FVector N = FVector::CrossProduct(Next-P, Eye-P).GetSafeNormal();
        const FVector Side = N * (.5 * Width * FMath::Sin(U*UE_DOUBLE_PI));
        const int32 J = Batch.Points.Num();
        Batch.Points.Append({P+Side,P-Side});
        Batch.Colors.Append({Color,Color});
        Batch.UVs.Append({{U,0.},{U,1.}});
        if (I>0) { Batch.Triangles.Append({J-2,J-1,J,J-1,J+1,J}); }
        P = Next;
    }
}
}

FVector AYaeLakeCharacter::FlightAt(double U) const
{
    U = FMath::Clamp(U,0.,1.);
    FVector P = FMath::Lerp(LaunchPoint,Destination,U);
    P.Z += 20.*FMath::Sin(U*UE_DOUBLE_PI);
    return P;
}

void AYaeLakeCharacter::HitWind(const FVector& Point, AActor* Direct)
{
    if (bImpacted) { return; }
    bImpacted = true;
    ImpactClock = CastClock;
    ImpactCenter = Point;
    WindAudio->FadeOut(.055f,0.f);
    if (BurstSound) { UGameplayStatics::PlaySound2D(this,BurstSound,.63f,CastRate); }
    UE_LOG(LogTemp,Display,TEXT("Storm contact actor=%s distance=%.1f radius=%.1f time=%.3f"),
        *GetNameSafe(Direct),FVector::Dist2D(Point,CastBase.GetLocation()),BlastRadius,CastClock);
    ScatterProps(Direct);
}

void AYaeLakeCharacter::DrawSpell()
{
    if (!bCasting)
    {
        for (const TCHAR* Name : {TEXT("Spiral"), TEXT("FrontInk"), TEXT("BackInk"), TEXT("Currents"),
             TEXT("Haze"), TEXT("Hot"), TEXT("Gleam"), TEXT("AirRibbons"), TEXT("WaterLight")})
        {
            Layer(Name)->SetVisibility(false);
        }
        return;
    }
    FVector P = GetMesh()->GetSocketLocation(TEXT("FX_Wind"));
    // Float above the palm during charge. Converge on the original animated
    // socket before launch so there is no discontinuity on the release frame.
    P.Z += 57.*Smooth(.08,.78,CastClock)*Smooth(3.49,2.95,CastClock);
    EffectTime = CastClock;
    if (CastClock >= Release)
    {
        if (!bLaunched)
        {
            bLaunched = true;
            LaunchPoint = CastBase.TransformPosition(FVector(91.9574047,9.3386103,136.0599774));
            Destination = CastBase.TransformPosition(FVector(FMath::Clamp(WindRange,500.f,7000.f),0.,86.));
            // Include the space between the player and the releasing hand.
            PreviousPoint = CastBase.TransformPosition(FVector(0.,0.,123.));
            FlightTime = FMath::Clamp(FVector::Dist(LaunchPoint,Destination)/FMath::Max(1.f,TravelSpeed),.24,1.70);
            UE_LOG(LogTemp,Display,TEXT("Storm release distance=%.0f flight=%.3f socket delta=%.3f"),
                WindRange,FlightTime,FVector::Dist(P,LaunchPoint));
        }
        if (!bImpacted)
        {
            Progress = FMath::Clamp((CastClock-Release)/FlightTime,0.,1.);
            P = FlightAt(Progress);
            FHitResult Contact;
            const FCollisionQueryParams Query(SCENE_QUERY_STAT(LakeStorm),false,this);
            if (GetWorld()->SweepSingleByChannel(Contact,PreviousPoint,P,FQuat::Identity,ECC_Visibility,
                    FCollisionShape::MakeSphere(73.f),Query))
            {
                HitWind(Contact.Location,Contact.GetActor());
            }
            else if (Progress >= 1.) { HitWind(P,nullptr); }
            PreviousPoint = P;
        }
        if (bImpacted) { P = ImpactCenter; }
        EffectTime = bImpacted ? Hit+CastClock-ImpactClock : Release+Progress*(Hit-Release);
    }

    const double Age = EffectTime-Hit;
    const double Gain = 1.85 + .65*Smooth(3.,3.62,EffectTime);
    const double Scale = FMath::Lerp(Gain,BlastRadius/49.,Smooth(0.,.19,Age));
    const FQuat Facing = (P-Lens->GetComponentLocation()).Rotation().Quaternion();
    RenderWind(EffectTime,P,Facing,[this](FName N){return Layer(N);},Vortex,nullptr,false,true,true,Scale);
    DrawTrails(P);
    const double Flash = Smooth(0.,.75,EffectTime)*Smooth(1.62,.72,Age);
    const double Impact = Smooth(0.,.29,Age);
    const double Diameter = 285.+BlastRadius*3.4*Impact;
    FBatch Glow;
    Glow.Ground(FVector(P.X,P.Y,.9),Diameter,Diameter,Tint(0x48cfff,(.45+.49*Impact)*Flash));
    Glow.Submit(Layer("WaterLight"));
}

void AYaeLakeCharacter::DrawBlades(const FVector& P, FBatch& Air)
{
    const double T = CastClock;
    const double Grow = Smooth(.25,1.25,T);
    if (Grow<.002 || bImpacted) { return; }
    const double InFlight = Smooth(3.42,3.74,T);
    const double R = Grow*(128.+67.*InFlight-30.*Smooth(2.8,3.35,T)*(1.-InFlight))*(1.+.025*FMath::Sin(T*31.));
    const FVector Eye = Lens->GetComponentLocation();
    const FVector Axis = (P-Eye).GetSafeNormal();
    const FVector X = FVector::CrossProduct(FVector::UpVector,Axis).GetSafeNormal();
    const FVector Y = FVector::CrossProduct(Axis,X);
    const double Tilt = .60 + .075*FMath::Sin(T*3.5) + .11*InFlight;
    const FVector DiskY = Y*Tilt+Axis*FMath::Sqrt(1.-Tilt*Tilt);
    const double Spin = T*7.1 + 1.2*FMath::Sin(T*2.) + 7.*FMath::Max(0.,T-Release);
    if (T<3.48)
    {
        const FVector Palm=GetMesh()->GetSocketLocation(TEXT("FX_Wind"));
        for(int I=0;I<6;++I)
        {
            const double A=T*8.+I*UE_DOUBLE_PI/3.;
            WindStrip(Air,Eye,14,I%3?1.15:2.4,Tint(I%2?0x77efff:0xffffff,Grow*.87),
                [=](double U){
                    const double B=A+U*4.5;
                    return FMath::Lerp(Palm,P,U)+(X*FMath::Cos(B)+Axis*FMath::Sin(B))*U*17.;
                });
        }
    }
    // Layered swept crescents. Each vane has a cyan underside, a white edge,
    // a fine internal cut and a short trail that follows the tip in 3D.
    for (int I=0;I<4;++I)
    {
        const double Phase = Spin+I*UE_DOUBLE_PI*.5;
        auto Tip = [=](double U,double Edge,double Lag)
        {
            U=FMath::Clamp(U,0.,1.);
            const double A = Phase - .40*U*U - Lag;
            const double Rad = R*(.065+.935*U);
            const double W = R*(.016+.171*FMath::Pow(1.-U,1.28))*(1.-Smooth(.90,1.,U));
            const FVector Out = X*FMath::Cos(A)+DiskY*FMath::Sin(A);
            const FVector Cross = DiskY*FMath::Cos(A)-X*FMath::Sin(A);
            return P+Out*Rad+Cross*(Edge*W);
        };
        for (int L=0;L<5;++L)
        {
            const double Low[]={-1.32,-1.08,-.54,.54,-.92};
            const double High[]={1.10,.98,.83,.99,-.77};
            const uint32 Colors[]={0x208ddb,0x67e6ff,0xe3ffff,0xffffff,0xf9ffff};
            for(int K=0;K<=26;++K)
            {
                const double U=K/26.;
                const double O=Grow*Smooth(.00,.13,U)*(L==0?.76:L==1?.88:.99);
                const int J=Air.Points.Num();
                Air.Points.Append({Tip(U,Low[L],0.),Tip(U,High[L],0.)});
                const FColor C=Tint(Colors[L],O);
                Air.Colors.Append({C,C});
                Air.UVs.Append({{U,0.},{U,1.}});
                if(K) {Air.Triangles.Append({J-2,J-1,J,J-1,J+1,J});}
            }
        }
        for (int J=0;J<6;++J)
        {
            const double Lag = .12+.085*J;
            WindStrip(Air,Eye,21,R*(J==0?.039:.011),Tint(J%2?0xd6ffff:0x68dfff,Grow*(.84-.093*J)),
               [=](double U){return Tip(.18+.81*U,-1.,Lag*(1.3-U));});
        }
        for(int J=0;J<4;++J)
        {
            const double S = R*(.99-.045*J);
            WindStrip(Air,Eye,23,R*(J?.009:.023),Tint(J%2?0x7adeff:0xffffff,Grow*(.8-.13*J)),
                [=](double U){
                    const double A=Phase-.39-U*(.86+.15*J);
                    return P+(X*FMath::Cos(A)+DiskY*FMath::Sin(A))*S*(1.-.085*U);
                });
        }
    }
}

void AYaeLakeCharacter::DrawShock(const FVector& P, FBatch& Air)
{
    const double T=CastClock-ImpactClock;
    if (!bImpacted || T>=2.) { return; }
    const FVector Eye=Lens->GetComponentLocation();
    const double R=BlastRadius;
    const double Fade=Smooth(.0,.055,T)*Smooth(1.84,.54,T);
    // A fast expanding air front followed by slower spirals and sprays on the lake.
    for (int I=0;I<56;++I)
    {
        const double Q=Random01(I+8);
        const double A=I*2.4+(I%2?1.:-1.)*T*(3.+4.*Q);
        const FVector X=FRotator(0.,I*93.,0.).Vector();
        const FVector Y=FQuat(X,I*1.007).RotateVector(FVector::UpVector);
        const double Span=R*(.86+.56*Q)*Smooth(-.02,.29,T)*(1.+.21*T);
        WindStrip(Air,Eye,36,R*(I%4?.012:.049),Tint(I%3?0xf5ffff:0x52ccff,Fade*.96),
            [=](double U){
                const double B=A+U*(2.+Q);
                return P+(X*FMath::Cos(B)+Y*FMath::Sin(B))*Span*(1.+U*.14);
            });
    }
    for (int I=0;I<132;++I)
    {
        const double Q=Random01(I+7);
        const double U=FMath::Clamp((T-.04*Q)/(.39+.57*Q),0.,1.);
        if(U>=1.||U<=0.) {continue;}
        const FVector Dir=FRotator(78.*Random01(I+57)-6.,I*137.507,0.).Vector();
        const double Span=R*(.16+1.74*FMath::Sqrt(U))*(.79+Q*.57);
        WindStrip(Air,Eye,6,I%5?4.:15.,Tint(I%3?0xf2ffff:0x5cceff,Fade*(1.-U*U)),
            [=](double D){return P+Dir*(Span-R*D*.49);});
    }
    for (int I=0;I<94;++I)
    {
        const double Q=Random01(I+7);
        const double U=FMath::Clamp((T-.18*Q)/(.83+.84*Q),0.,1.);
        if(U>=1.||U<=0.) { continue; }
        const FVector Dir=FRotator(0.,I*137.508+T*21.,0.).Vector();
        const double Span=R*(.28+1.54*FMath::Sqrt(U))*(.84+.54*Random01(I+45));
        const FVector Surface(P.X,P.Y,2.);
        WindStrip(Air,Eye,16,I%3?6.:26.,Tint(I%5?0xebffff:0x53d5ff,Fade*(1.-U*U)),
            [=](double D){
                return Surface+Dir*(Span+D*.28*R)+FVector::UpVector*(R*FMath::Sin(D*1.88)*(.17+.75*Q)*FMath::Sin(UE_DOUBLE_PI*U));
            });
    }
}

void AYaeLakeCharacter::DrawTrails(const FVector& P)
{
    FBatch Air;
    DrawBlades(P,Air);
    DrawShock(P,Air);
    if (bLaunched && (!bImpacted || CastClock-ImpactClock<.27))
    {
        const double Fade = bImpacted? Smooth(.27,0.,CastClock-ImpactClock):1.;
        const FVector Eye=Lens->GetComponentLocation();
        const FVector Right=CastBase.GetUnitAxis(EAxis::Y);
        const double Reach=FMath::Min(Progress, 880./FMath::Max(1.,FVector::Dist(LaunchPoint,Destination)));
        for(int I=0;I<41;++I)
        {
            const double A=I*2.4+CastClock*3.27;
            const double Spread=16.+64.*Random01(I+88);
            WindStrip(Air,Eye,32,I%5?2.2:7.,Tint(I%3?0xf3ffff:0x54cdff,Fade*(.27+.69*Random01(I+18))),
                [=,this](double U){
                    const double B=A+U*5.8;
                    return FlightAt(Progress-Reach*U*(.42+.58*Random01(I)))+
                        (Right*FMath::Cos(B)+FVector::UpVector*FMath::Sin(B))*Spread*(.68+.59*U);
                });
        }
    }
    Air.Submit(Layer("AirRibbons"),false);
}

void AYaeLakeCharacter::DrawSurface(float Dt)
{
    const FVector Feet = GetMesh()->GetComponentLocation();
    const FVector Here(Feet.X,Feet.Y,0.5);
    FBatch Shadows, Ripples, Petals;
    const double Contact = Smooth(100., 0., Feet.Z);
    Shadows.Ground(Here,103,127,Tint(0xFFFFFF,.36*Contact));
    const bool Moving = GetVelocity().Size2D() > 28.;
    for (int32 Foot=0; Foot<2; ++Foot)
    {
        FVector P = GetMesh()->GetSocketLocation(Foot ? TEXT("foot_l") : TEXT("foot_r"));
        const double OnWater = Smooth(31.,13.,P.Z);
        P.Z = .4;
        Shadows.Ground(P,33,48,Tint(0xffffff,OnWater*.42));
        if (Moving && Clock>=NextFootfall && Foot==FootIndex && OnWater>.38)
        {
            Wakes.Add({P,Clock,84.f});
            FootIndex = 1-FootIndex;
            NextFootfall = Clock+.21;
        }
        if (!Moving && Contact>.4)
        {
            const double U = Fract(Clock*.52+Foot*.36);
            double D = 18.+97.*U;
            Ripples.Ground(P,D,D,Tint(0xfffee6,.53*OnWater*FMath::Sin(U*UE_DOUBLE_PI)));
        }
    }
    Wakes.RemoveAll([this](const FWake& W){ return Clock-W.Birth>=1.22; });
    for (const FWake& W : Wakes)
    {
        const double U = (Clock-W.Birth)/1.22;
        const double D = 12.+W.Radius*FMath::Sqrt(U);
        Ripples.Ground(W.Point,D,D,Tint(0xeaffff,.93*(1.-U)));
    }
    if (bCasting && bImpacted)
    {
        for (int32 I=0; I<3; ++I)
        {
            const double U = Smooth(.105*I,1.79,CastClock-ImpactClock);
            const double D = BlastRadius*(4.2-.34*I)*FMath::Sqrt(U);
            Ripples.Ground(FVector(ImpactCenter.X,ImpactCenter.Y,.7), D,D, Tint(0xffffff,.96*FMath::Sin(U*UE_DOUBLE_PI)));
        }
    }
    Shadows.Submit(Layer("Contact"));
    // Lantern and gate contacts remain fixed in the landscape.
    for (const FVector2D& Pier : {FVector2D(1420,-859),FVector2D(1460,-531),
         FVector2D(1320,-939),FVector2D(1320,-449),FVector2D(941,-891),FVector2D(941,-405)})
    {
        const FName Group = Pier.X>1380 ? FName("Wind_Arch") : FName(Pier.X>1000 ? (Pier.Y<-700?"Wind_L1":"Wind_L2") : (Pier.Y<-700?"Wind_L3":"Wind_L4"));
        if (BrokenGroups.Contains(Group)) {continue;}
        const double U = Fract(Clock*.44+Pier.Y*.78);
        const double D = (Pier.X>1380 ? 74. : 46.)+U*69.;
        Ripples.Ground(FVector(Pier,.7),D,D,Tint(0xfffede,.67*FMath::Sin(U*UE_DOUBLE_PI)));
    }
    Ripples.Submit(Layer("Ripples"),false);
    const FVector Across = Lens->GetRightVector(), Up = Lens->GetUpVector();
    // Keep the drifting petals in the landscape so camera motion has parallax.
    for (int32 I=0; I<990; ++I)
    {
        const double U = Fract(Random01(I+2)+Clock*(.042+.038*Random01(I+8)));
        const double A = Clock*2.6+I;
        const FVector P((Random01(I+53)-.5)*6100+62*FMath::Sin(A*.35),
                        (Random01(I+59)-.5)*5950-654.*U+41*FMath::Cos(A),
                        (1.-U)*615.+19*FMath::Sin(A));
        if (FVector::DistSquared(P,Here)>FMath::Square(2000.) || P.Z<.2) { continue; }
        const double Size = 2.3+3.6*Random01(I+10);
        const double C = FMath::Cos(A), S = FMath::Sin(A);
        const double Alpha = Smooth(0,.08,U)*Smooth(1.,.89,U);
        Petals.Quad(P,(Across*C+Up*S)*Size,(Across*S-Up*C)*(.65*Size*FMath::Sin(A*.74)),Tint(0xffffff,Alpha));
    }
    Petals.Submit(Layer("Petals"));
}