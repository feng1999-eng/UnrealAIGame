#include "WindStage.h"
#include "WindDrawing.h"
#include "WindControls.h"
#include "Engine/GameViewportClient.h"
#include "WindCamera.h"

#include "Animation/AnimSequence.h"
#include "Camera/CameraComponent.h"
#include "Components/AudioComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#include "GameFramework/PlayerController.h"
#include "InputCoreTypes.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Misc/CommandLine.h"
#include "Misc/Paths.h"
#include "Sound/SoundWave.h"
#include "UnrealClient.h"

IMPLEMENT_MODULE(FDefaultModuleImpl, YaeWind)

using namespace WindDrawing;

AWindStageMode::AWindStageMode()
{
    DefaultPawnClass = nullptr;
}

AWindStage::AWindStage()
{
    PrimaryActorTick.bCanEverTick = true;
    RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Stage"));
    Lens = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
    Lens->SetupAttachment(RootComponent);
    Lens->SetProjectionMode(ECameraProjectionMode::Orthographic);
    Lens->SetAutoCalculateOrthoPlanes(false);
    Lens->SetOrthoNearClipPlane(1);
    Lens->SetOrthoFarClipPlane(3000);
    Lens->SetUpdateOrthoPlanes(false);
    Lens->SetConstraintAspectRatio(false);
    Lens->bOverrideAspectRatioAxisConstraint = true;
    Lens->AspectRatioAxisConstraint = EAspectRatioAxisConstraint::AspectRatio_MaintainXFOV;

    SetWindExposure(Lens->PostProcessSettings);

    Hero = CreateDefaultSubobject<USkeletalMeshComponent>(TEXT("Yae"));
    Outline = CreateDefaultSubobject<USkeletalMeshComponent>(TEXT("InkOutline"));
    for (USkeletalMeshComponent* Body : { Hero.Get(), Outline.Get() })
    {
        Body->SetupAttachment(RootComponent);
        Body->SetRelativeRotation(FRotator(0, -90, 0));
        Body->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Body->SetCastShadow(false);
        Body->VisibilityBasedAnimTickOption = EVisibilityBasedAnimTickOption::AlwaysTickPoseAndRefreshBones;
        Body->SetBoundsScale(2.0f);
    }
    Audio = CreateDefaultSubobject<UAudioComponent>(TEXT("WindSound"));
    Audio->SetupAttachment(RootComponent);
    Audio->bAutoActivate = false;
    Audio->bAllowSpatialization = false;
    Audio->SetVolumeMultiplier(.58f);

    // Individual translucent passes follow the draw order in the reference.
    auto AddLayer = [this](const TCHAR* Name, int32 Order)
    {
        UProceduralMeshComponent* Mesh = CreateDefaultSubobject<UProceduralMeshComponent>(Name);
        Mesh->SetupAttachment(RootComponent);
        Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Mesh->SetCastShadow(false);
        Mesh->SetTranslucentSortPriority(Order);
        Mesh->SetCanEverAffectNavigation(false);
        Mesh->bUseComplexAsSimpleCollision = false;
        Mesh->bVisibleInRayTracing = false;
        StageLayers.Add(Name, Mesh);
    };
    AddLayer(TEXT("Lake"), -20);
    AddLayer(TEXT("Contact"), -10);
    AddLayer(TEXT("Ripples"), -9);
    AddLayer(TEXT("Currents"), -6);
    AddLayer(TEXT("Haze"), -1);
    AddLayer(TEXT("BackInk"), 1);
    AddLayer(TEXT("Spiral"), 3);
    AddLayer(TEXT("Hot"), 5);
    AddLayer(TEXT("FrontInk"), 6);
    AddLayer(TEXT("Gleam"), 7);
    AddLayer(TEXT("Petals"), 9);
}

UProceduralMeshComponent* AWindStage::Layer(FName Name) const
{
    return StageLayers.FindChecked(Name).Get();
}

void AWindStage::PrepareStage()
{
    // Run when authoring the level. References and the preview pose serialize
    // with the stage, including the alternate material for the atlas path.
    auto Material = [](const TCHAR* Name)
    {
        return LoadObject<UMaterialInterface>(nullptr, *FString::Printf(TEXT("/Game/YaeWind/Materials/M_%s.M_%s"), Name, Name));
    };
    USkeletalMesh* Mesh = LoadObject<USkeletalMesh>(nullptr, TEXT("/Game/YaeWind/Hero/SK_Yae.SK_Yae"));
    UAnimSequence* Sequence = LoadObject<UAnimSequence>(nullptr, TEXT("/Game/YaeWind/Hero/SK_Yae_Anim.SK_Yae_Anim"));
    Hero->SetSkeletalMesh(Mesh);
    Hero->OverrideAnimationData(Sequence, false, false, 1.25f, 1.f);
    Outline->SetSkeletalMesh(Mesh);
    Outline->SetLeaderPoseComponent(Hero);
    UMaterialInterface* Ink = Material(TEXT("InkOutline"));
    for (int32 I = 0; I < Hero->GetNumMaterials(); ++I)
    {
        Outline->SetMaterial(I, Ink);
    }
    Audio->SetSound(LoadObject<USoundWave>(nullptr, TEXT("/Game/YaeWind/FX/S_Wind.S_Wind")));
    WindMaterial = Material(TEXT("SpiralWind"));
    SheetMaterial = Material(TEXT("WindSheet"));
    Layer("Lake")->SetMaterial(0, Material(TEXT("ShrineLake")));
    Layer("Contact")->SetMaterial(0, Material(TEXT("Contact")));
    Layer("Ripples")->SetMaterial(0, Material(TEXT("Ripple")));
    Layer("Petals")->SetMaterial(0, Material(TEXT("Petals")));
    Layer("Spiral")->SetMaterial(0, WindMaterial);
    for (FName Name : { FName("Currents"), FName("BackInk"), FName("FrontInk") })
    {
        Layer(Name)->SetMaterial(0, Material(TEXT("WindStroke")));
    }
    for (FName Name : { FName("Haze"), FName("Hot"), FName("Gleam") })
    {
        Layer(Name)->SetMaterial(0, Material(TEXT("WindGlow")));
    }
    DrawFrame(1.25);
}

void AWindStage::BeginPlay()
{
    Super::BeginPlay();
    Viewer = GetWorld()->GetFirstPlayerController();
    if (!Viewer || !Hero->GetSkeletalMeshAsset() || !SheetMaterial || !WindMaterial)
    {
        UE_LOG(LogTemp, Error, TEXT("Wind stage is missing its camera controller or authored assets."));
        SetActorTickEnabled(false);
        return;
    }
    Viewer->bAutoManageActiveCameraTarget = false;
    Viewer->SetViewTarget(this);
    Hero->SetComponentTickEnabled(false);
    Outline->SetLeaderPoseComponent(Hero, true);
    for (int32 I = 1; I < Hero->GetNumMaterials(); ++I)
    {
        CelMaterials.Add(Hero->CreateDynamicMaterialInstance(I));
    }
    Shader = UMaterialInstanceDynamic::Create(WindMaterial, this);
    Sheet = UMaterialInstanceDynamic::Create(SheetMaterial, this);
    const TCHAR* Args = FCommandLine::Get();
    WindView = FSceneViewExtensions::NewExtension<FWindViewExtension>(GetWorld());
    const bool ShowControls = FParse::Param(Args, TEXT("WindUI"));
    bUseAtlas |= FParse::Param(Args, TEXT("WindAtlas"));
    if (FParse::Param(Args, TEXT("WindTop")))
    {
        View = EView::Top;
    }
#if !UE_BUILD_SHIPPING
    if (FParse::Value(Args, TEXT("WindCaptureFPS="), CaptureRate) && CaptureRate > 0)
    {
        CaptureRate = FMath::Clamp(CaptureRate, 1, 120);
        FParse::Value(Args, TEXT("WindCaptureStep="), CaptureStep);
        CaptureStep = FMath::Max(1, CaptureStep);
        CaptureDir = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("WindFrames") /
            FDateTime::Now().ToString(TEXT("%Y%m%d-%H%M%S")));
        IFileManager::Get().MakeDirectory(*CaptureDir, true);
        UE_LOG(LogTemp, Display, TEXT("Wind frames: %s"), *CaptureDir);
        bSound = false;
    }
#endif
    if (ShowControls && GetWorld()->GetGameViewport())
    {
        SAssignNew(Controls, SWindControls, this);
        GetWorld()->GetGameViewport()->AddViewportWidgetContent(Controls.ToSharedRef(), 10);
        Viewer->SetInputMode(FInputModeGameAndUI().SetHideCursorDuringCapture(false));
        Viewer->bShowMouseCursor = true;
    }
    CastWind();
}

void AWindStage::EndPlay(const EEndPlayReason::Type EndPlayReason)
{
    if (Controls && GetWorld()->GetGameViewport())
    {
        GetWorld()->GetGameViewport()->RemoveViewportWidgetContent(Controls.ToSharedRef());
        Controls.Reset();
    }
    WindView.Reset();
    Super::EndPlay(EndPlayReason);
}

void AWindStage::SyncSound()
{
    Audio->Stop();
    if (bSound && bPlaying && Time < Duration)
    {
        Audio->SetPitchMultiplier(Speed);
        Audio->Play(Time);
    }
}

void AWindStage::CastWind()
{
    Time = 0;
    bPlaying = true;
    SyncSound();
    DrawFrame(Time);
}

void AWindStage::SeekWind(double Seconds)
{
    Time = FMath::Clamp(Seconds, 0., Duration);
    bPlaying = false;
    SyncSound();
    DrawFrame(Time);
}

void AWindStage::TogglePlayback()
{
    if (Time >= Duration) { Time = 0; }
    bPlaying = !bPlaying;
    SyncSound();
}

void AWindStage::ToggleSound()
{
    bSound = !bSound;
    SyncSound();
}

void AWindStage::CycleSpeed()
{
    if (Speed == 1.) { Speed = .5; }
    else if (Speed == .5) { Speed = .25; }
    else if (Speed == .25) { Speed = 1.5; }
    else { Speed = 1.; }
    SyncSound();
}

void AWindStage::UpdateInput(double DeltaSeconds)
{
    auto Pressed = [this](FKey Key) { return Viewer->WasInputKeyJustPressed(Key); };
    if (Pressed(EKeys::R))
    {
        CastWind();
    }
    if (Pressed(EKeys::SpaceBar)) { TogglePlayback(); }
    if (Pressed(EKeys::Left)) { SeekWind(Time - 1. / 60.); }
    if (Pressed(EKeys::Right)) { SeekWind(Time + 1. / 60.); }
    if (Pressed(EKeys::One)) { View = EView::Show; }
    if (Pressed(EKeys::Two)) { View = EView::Top; }
    if (Pressed(EKeys::Three)) { View = EView::Orbit; }
    if (Pressed(EKeys::F)) { bShowEffect = !bShowEffect; }
    if (Pressed(EKeys::B)) { bUseAtlas = !bUseAtlas; }
    if (Pressed(EKeys::L)) { bLoop = !bLoop; }
    if (Pressed(EKeys::M)) { ToggleSound(); }
    if (Pressed(EKeys::Tab)) { CycleSpeed(); }
    if (Pressed(EKeys::H) && Controls)
    {
        const bool bVisible = !Controls->GetVisibility().IsVisible();
        Controls->SetVisibility(bVisible ? EVisibility::SelfHitTestInvisible : EVisibility::Collapsed);
        Viewer->bShowMouseCursor = bVisible;
    }
    if (View == EView::Orbit)
    {
        float DX = 0, DY = 0;
        if (Viewer->IsInputKeyDown(EKeys::LeftMouseButton))
        {
            Viewer->GetInputMouseDelta(DX, DY);
        }
        const double Turn = double(Viewer->IsInputKeyDown(EKeys::D));
        OrbitAzimuth += DX * .008 + (Turn - double(Viewer->IsInputKeyDown(EKeys::A))) * 1.6 * DeltaSeconds;
        const double Pan = double(Viewer->IsInputKeyDown(EKeys::W)) - double(Viewer->IsInputKeyDown(EKeys::S));
        OrbitPitch = FMath::Clamp(OrbitPitch + .008 * DY + Pan * DeltaSeconds, -.059, 1.33);
        if (Pressed(EKeys::MouseScrollUp)) { OrbitHeight = FMath::Max(9., OrbitHeight / 1.15); }
        if (Pressed(EKeys::MouseScrollDown)) { OrbitHeight = FMath::Min(84., OrbitHeight * 1.15); }
    }
}

void AWindStage::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);
#if !UE_BUILD_SHIPPING
    if (CaptureRate > 0)
    {
        CaptureNext();
        return;
    }
#endif
    UpdateInput(DeltaSeconds);
    if (bPlaying)
    {
        Time += DeltaSeconds * Speed;
        if (Time >= Duration)
        {
            Time = bLoop ? FMath::Fmod(Time, Duration) : Duration;
            bPlaying = bLoop;
            SyncSound();
        }
    }
    DrawFrame(Time);
}

#if !UE_BUILD_SHIPPING
void AWindStage::CaptureNext()
{
    if (FScreenshotRequest::IsScreenshotRequested())
    {
        return;
    }
    if (CaptureFrame < 0)
    {
        ++CaptureFrame;
        DrawFrame(0);
        return;
    }
    if (CaptureFrame >= CaptureRate * Duration)
    {
        SetActorTickEnabled(false);
        UE_LOG(LogTemp, Display, TEXT("Wind capture complete"));
        FGenericPlatformMisc::RequestExit(false);
        return;
    }
    Time = double(CaptureFrame) / CaptureRate;
    DrawFrame(Time);
    const FString File = CaptureDir / FString::Printf(TEXT("%04d.png"), CaptureFrame);
    FScreenshotRequest::RequestScreenshot(File, Controls.IsValid(), false);
    CaptureFrame += CaptureStep;
}
#endif

void AWindStage::DrawFrame(double Seconds)
{
    int32 W = 0, H = 0;
    if (Viewer)
    {
        Viewer->GetViewportSize(W, H);
    }
    const double Aspect = W > 0 && H > 0 ? double(W) / H : 16. / 9.;
    Hero->SetPosition(float(Seconds), false);
    Hero->TickAnimation(0.f, false);
    Hero->RefreshBoneTransforms();
    DrawCamera(Seconds, Aspect);
    DrawLake(Seconds, Aspect);

    // The FBX track already contains the complete flight. Use the analytical
    // endpoint after the sub-frame hit to avoid rounding 4.47 s to frame 268.
    FVector Center = Hero->GetSocketLocation(TEXT("FX_Wind"));
    if (Seconds >= Release)
    {
        constexpr double FlightDuration = Hit - Release;
        const double U = FMath::Clamp((Seconds - Release) / FlightDuration, 0., 1.);
        const FVector Launch(91.9574047, 9.3386103, 136.0599774);
        FVector Local = FMath::Lerp(Launch, FVector(31 * Cm, 0, 9 * Cm), U);
        Local.Z += 1.4 * Cm * FMath::Sin(UE_DOUBLE_PI * U);
        Center = GetActorTransform().TransformPosition(Local);
    }
    DrawWind(Seconds, Center);
}

void AWindStage::DrawCamera(double T, double Aspect)
{
    const bool Top = View == EView::Top;
    const double Out = Smooth(3.07, 4.39, T) * Smooth(6.34, 5.33, T);
    const double Rise = Smooth(.14, 1.26, T) * Smooth(3.71, 3.11, T);
    const double Whip = Smooth(2.78, 3.50, T) * Smooth(4.36, 3.50, T);
    double Azimuth = Top ? -.78 : -.54 - .16 * Rise - .65 * Out - .48 * Whip;
    double Pitch = Top ? .74 : .117 + .074 * Out;
    double Height = Top ? 30 + 5 * Rise + 7 * Out : 30.5 + 7.9 * Rise;
    Height = FMath::Max(Height + Out * 3, (24. + Out * 30) / Aspect);
    const double FocusHeight = Top ? 9.15 + 2.15 * Rise + 1.5 * Out : 9.9 + 2.91 * Rise - .57 * Out;
    FVector Focus((Top ? 2. : 0.) + Out * 14., 0., FocusHeight);
    if (View == EView::Orbit)
    {
        Azimuth = OrbitAzimuth;
        Pitch = OrbitPitch;
        Height = OrbitHeight;
        Focus = FVector(0., 0., 12.);
    }
    const FVector Eye(FMath::Cos(Azimuth) * FMath::Cos(Pitch),
                      -FMath::Sin(Azimuth) * FMath::Cos(Pitch), FMath::Sin(Pitch));
    Lens->SetRelativeLocationAndRotation((Focus + Eye * 84.) * Cm, (-Eye).Rotation());
    Lens->SetOrthoWidth(Height * Cm * Aspect);
    Lens->SetAspectRatio(Aspect);
    const FVector Light = Lens->GetRightVector() * .38 + Lens->GetUpVector() * .77 - Lens->GetForwardVector() * .69;
    for (UMaterialInstanceDynamic* Mat : CelMaterials)
    {
        Mat->SetVectorParameterValue(TEXT("KeyDir"), FLinearColor(Light.X, Light.Y, Light.Z));
    }
}

void AWindStage::DrawLake(double T, double Aspect)
{
    const double Width = Lens->OrthoWidth;
    const double Height = Width / Aspect;
    const FVector Camera = Lens->GetComponentLocation();
    const FQuat Facing = Lens->GetComponentQuat();
    UProceduralMeshComponent* Lake = Layer("Lake");
    Lake->SetWorldLocationAndRotation(Camera + Lens->GetForwardVector() * 1250., Facing);
    FBatch Background;
    Background.Billboard(Width * 1.001, Height * 1.001, FColor::White, View == EView::Top ? 2. / 3. : 0.);
    Background.Submit(Lake);

    FBatch Shadows, Rings;
    Shadows.Ground(FVector::ZeroVector, 13 * Cm, 21 * Cm, Tint(0xffffff, .34));
    for (int32 Foot = 0; Foot < 2; ++Foot)
    {
        FVector P = Hero->GetSocketTransform(Foot ? TEXT("foot_l") : TEXT("foot_r"), RTS_Actor).GetLocation();
        P.Z = 0;
        Shadows.Ground(P, 4 * Cm, 7 * Cm, Tint(0xffffff, .43));
        for (int32 K = 0; K < 2; ++K)
        {
            const double U = Fract(T * 3 / 7. + K * .5 + Foot * .13);
            const double D = (1 + U * 6) * Cm * 2.08;
            Rings.Ground(P, D, D, Tint(0xfffeeb, .53 * FMath::Sin(U * UE_DOUBLE_PI)));
        }
    }
    for (int32 J = 0; J < 2; ++J)
    {
        const double U = Smooth(Hit + J * .1, Hit + 1.21, T);
        const double D = U * 20 * Cm * 2.08;
        Rings.Ground(FVector(31 * Cm, 0, 0), D, D, Tint(0xfffeeb, .9 * FMath::Sin(UE_DOUBLE_PI * U)));
    }
    Shadows.Submit(Layer("Contact"));
    Rings.Submit(Layer("Ripples"));

    FBatch Sakura;
    auto Seed = [](int32 I) { return Fract(FMath::Sin(71.7 * I + 14.) * 4523.83); };
    const double Pixel = Width / 1280.;
    for (int32 I = 0; I < 38; ++I)
    {
        const double U = Fract(Seed(I + 2) + T / Duration);
        const double X = 1.04 - 1.14 * U;
        const double Y = Seed(I + 58) * .9 + .06 * FMath::Sin(U * 12 + I) + .03 * FMath::Cos(U * 20);
        const double Size = (.4 + Seed(I) * .73) * Pixel;
        const double Angle = I + U * 12;
        const double C = FMath::Cos(Angle), S = FMath::Sin(Angle);
        Sakura.Quad(FVector(0, Width * (X - .5) + 7 * Pixel, Height * (.5 - Y) - 4 * Pixel),
                    FVector(0, C, -S) * (Size * 7), FVector(0, S, C) * (Size * 4 * FMath::Sin(I + U * 21)),
                    Tint(0xffffff, .45 + Seed(I) * .44));
    }
    Layer("Petals")->SetWorldLocationAndRotation(Camera + Lens->GetForwardVector() * 100., Facing);
    Sakura.Submit(Layer("Petals"));
}