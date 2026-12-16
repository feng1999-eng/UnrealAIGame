#include "YaeLakeCharacter.h"
#include "WindCamera.h"
#include "WindDrawing.h"
#include "LakeMotionInstance.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "InputMappingContext.h"
#include "InputAction.h"
#include "Engine/LocalPlayer.h"
#include "Camera/PlayerCameraManager.h"

#include "Animation/AnimSequence.h"
#include "Camera/CameraComponent.h"
#include "Components/AudioComponent.h"
#include "Components/CapsuleComponent.h"
#include "Components/InputComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/SkeletalMesh.h"
#if WITH_EDITOR
#include "Components/StaticMeshComponent.h"
#include "Engine/Texture.h"
#include "TextureCompiler.h"
#include "Engine/StaticMeshActor.h"
#include "EngineUtils.h"
#endif
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SpringArmComponent.h"
#include "InputCoreTypes.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Sound/SoundWave.h"

using namespace WindDrawing;

AYaeLakeCharacter::AYaeLakeCharacter()
{
    PrimaryActorTick.bCanEverTick = true;
    AutoPossessPlayer = EAutoReceiveInput::Player0;
    bUseControllerRotationYaw = false;
    GetCapsuleComponent()->InitCapsuleSize(31.f, 88.f);
    UCharacterMovementComponent* Movement = GetCharacterMovement();
    Movement->bOrientRotationToMovement = true;
    Movement->RotationRate = FRotator(0, 500, 0);
    Movement->MaxWalkSpeed = 500;
    Movement->MinAnalogWalkSpeed = 20;
    Movement->BrakingDecelerationFalling = 1500;
    Movement->MaxAcceleration = 2200;
    Movement->BrakingDecelerationWalking = 2000;
    Movement->JumpZVelocity = 500;
    Movement->AirControl = .35f;

    USkeletalMeshComponent* Body = GetMesh();
    Body->SetRelativeLocationAndRotation(FVector(0,0,-90), FRotator(0,-90,0));
    Ink = CreateDefaultSubobject<USkeletalMeshComponent>(TEXT("Ink"));
    Ink->SetupAttachment(Body);
    Mirror = CreateDefaultSubobject<USkeletalMeshComponent>(TEXT("Reflection"));
    Mirror->SetupAttachment(Body);
    Mirror->SetRelativeScale3D(FVector(1,1,-1));
    for (USkeletalMeshComponent* Part : {Body, Ink.Get(), Mirror.Get()})
    {
        Part->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Part->SetCastShadow(false);
        Part->VisibilityBasedAnimTickOption = EVisibilityBasedAnimTickOption::AlwaysTickPoseAndRefreshBones;
        Part->SetBoundsScale(1.5f);
        Part->bVisibleInRayTracing = false;
    }
    Arm = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraArm"));
    Arm->SetupAttachment(GetCapsuleComponent());
    Arm->SetUsingAbsoluteRotation(false);
    Arm->bUsePawnControlRotation = true;
    Arm->SetRelativeRotation(FRotator(Elevation,0,0));
    Arm->TargetArmLength = Distance;
    Arm->TargetOffset = FVector(0,0,9);
    Arm->bDoCollisionTest = true;
    Arm->ProbeSize = 8;
    Lens = CreateDefaultSubobject<UCameraComponent>(TEXT("FollowCamera"));
    Lens->SetupAttachment(Arm, USpringArmComponent::SocketName);
    Lens->SetFieldOfView(63);
    Lens->SetConstraintAspectRatio(false);
    Lens->bOverrideAspectRatioAxisConstraint = true;
    Lens->AspectRatioAxisConstraint = EAspectRatioAxisConstraint::AspectRatio_MaintainXFOV;
    SetWindExposure(Lens->PostProcessSettings);

    WindAudio = CreateDefaultSubobject<UAudioComponent>(TEXT("WindAudio"));
    WindAudio->SetupAttachment(GetCapsuleComponent());
    WindAudio->bAutoActivate = false;
    WindAudio->bAllowSpatialization = false;
    WindAudio->SetVolumeMultiplier(.58f);

    auto Add = [this](const TCHAR* Label, int32 Order)
    {
        auto* Mesh = CreateDefaultSubobject<UProceduralMeshComponent>(Label);
        Mesh->SetupAttachment(GetCapsuleComponent());
        Mesh->SetAbsolute(true, true, true);
        Mesh->SetCanEverAffectNavigation(false);
        Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        Mesh->SetCastShadow(false);
        Mesh->SetTranslucentSortPriority(Order);
        Mesh->bVisibleInRayTracing = false;
        WindPasses.Add(Label, Mesh);
    };
    Add(TEXT("Contact"), -15);
    Add(TEXT("Ripples"), -14);
    Add(TEXT("WaterLight"), -13);
    Add(TEXT("Currents"), -6);
    Add(TEXT("Haze"), -1);
    Add(TEXT("BackInk"), 1);
    Add(TEXT("AirRibbons"), 2);
    Add(TEXT("Spiral"), 3);
    Add(TEXT("Hot"), 5);
    Add(TEXT("FrontInk"), 6);
    Add(TEXT("Gleam"), 7);
    Add(TEXT("Petals"), 9);
}

UProceduralMeshComponent* AYaeLakeCharacter::Layer(FName Name) const
{
    return WindPasses.FindChecked(Name).Get();
}

// Called once at level creation. The map owns hard references for cooking.
void AYaeLakeCharacter::SetupLakeAssets()
{
#if WITH_EDITORONLY_DATA
    if (IsRunningCommandlet() && GetWorld() && GetWorld()->EditorViews.IsValidIndex(3))
    {
        // LVT_Perspective. Store an opening view for the level editor.
        GetWorld()->EditorViews[3] = FLevelViewportInfo(FVector(-351,0,147), FRotator(-8.,0.,0.), 10000.f);
    }
#endif
    auto Material = [](const TCHAR* Name)
    {
        return LoadObject<UMaterialInterface>(nullptr, *FString::Printf(TEXT("/Game/YaeWind/Materials/M_%s.M_%s"), Name, Name));
    };
    USkeletalMesh* Yae = LoadObject<USkeletalMesh>(nullptr, TEXT("/Game/YaeWind/Hero/SK_Yae.SK_Yae"));
    Stand = LoadObject<UAnimSequence>(nullptr, TEXT("/Game/YaeWind/Hero/Movement/A_TP_Idle.A_TP_Idle"));
    Jog = LoadObject<UAnimSequence>(nullptr, TEXT("/Game/YaeWind/Hero/Movement/A_TP_Run.A_TP_Run"));
    WalkCycle = LoadObject<UAnimSequence>(nullptr, TEXT("/Game/YaeWind/Hero/Movement/A_TP_Walk.A_TP_Walk"));
    LaunchCycle = LoadObject<UAnimSequence>(nullptr, TEXT("/Game/YaeWind/Hero/Movement/A_TP_Jump.A_TP_Jump"));
    FallCycle = LoadObject<UAnimSequence>(nullptr, TEXT("/Game/YaeWind/Hero/Movement/A_TP_Fall.A_TP_Fall"));
    LandCycle = LoadObject<UAnimSequence>(nullptr, TEXT("/Game/YaeWind/Hero/Movement/A_TP_Land.A_TP_Land"));
    LocomotionMap = LoadObject<UInputMappingContext>(nullptr, TEXT("/Game/Input/IMC_Default.IMC_Default"));
    MouseMap = LoadObject<UInputMappingContext>(nullptr, TEXT("/Game/Input/IMC_MouseLook.IMC_MouseLook"));
    AbilityMap = LoadObject<UInputMappingContext>(nullptr, TEXT("/Game/YaeWind/Input/IMC_Yae.IMC_Yae"));
    MoveInput = LoadObject<UInputAction>(nullptr, TEXT("/Game/Input/Actions/IA_Move.IA_Move"));
    LookInput = LoadObject<UInputAction>(nullptr, TEXT("/Game/Input/Actions/IA_Look.IA_Look"));
    MouseInput = LoadObject<UInputAction>(nullptr, TEXT("/Game/Input/Actions/IA_MouseLook.IA_MouseLook"));
    JumpInput = LoadObject<UInputAction>(nullptr, TEXT("/Game/Input/Actions/IA_Jump.IA_Jump"));
    WindInput = LoadObject<UInputAction>(nullptr, TEXT("/Game/YaeWind/Input/IA_WindCast.IA_WindCast"));
    PaceInput = LoadObject<UInputAction>(nullptr, TEXT("/Game/YaeWind/Input/IA_ChangePace.IA_ChangePace"));
    Spell = LoadObject<UAnimSequence>(nullptr, TEXT("/Game/YaeWind/Hero/SK_Yae_Anim.SK_Yae_Anim"));
    for (USkeletalMeshComponent* Body : {GetMesh(), Ink.Get(), Mirror.Get()})
    {
        Body->SetSkeletalMesh(Yae);
        Body->OverrideAnimationData(Stand, true, false, 0, 1);
    }
    Ink->SetLeaderPoseComponent(GetMesh());
    Mirror->SetLeaderPoseComponent(GetMesh());
    UMaterialInterface* Edge = Material(TEXT("InkOutline"));
    for (int32 Slot=0; Slot<GetMesh()->GetNumMaterials(); ++Slot)
    {
        Ink->SetMaterial(Slot, Edge);
    }
    WindAudio->SetSound(LoadObject<USoundWave>(nullptr, TEXT("/Game/YaeWind/FX/S_WindRise.S_WindRise")));
    BurstSound = LoadObject<USoundWave>(nullptr, TEXT("/Game/YaeWind/FX/S_WindBurst.S_WindBurst"));
    ShatterSound = LoadObject<USoundWave>(nullptr, TEXT("/Game/YaeWind/FX/S_ShardScatter.S_ShardScatter"));
    StonePaint = Material(TEXT("LakePaint"));
    StoneMirror = Material(TEXT("LakeReflection"));
    Spiral = Material(TEXT("SpiralWind"));
    Layer("Spiral")->SetMaterial(0, Spiral);
    Layer("Contact")->SetMaterial(0, Material(TEXT("Contact")));
    Layer("Ripples")->SetMaterial(0, Material(TEXT("Ripple")));
    Layer("Petals")->SetMaterial(0, Material(TEXT("Petals")));
    for (const TCHAR* N : {TEXT("BackInk"), TEXT("FrontInk"), TEXT("Currents"), TEXT("AirRibbons")})
    {
        Layer(N)->SetMaterial(0, Material(TEXT("WindStroke")));
    }
    for (const TCHAR* N : {TEXT("WaterLight"), TEXT("Haze"), TEXT("Hot"), TEXT("Gleam")})
    {
        Layer(N)->SetMaterial(0, Material(TEXT("WindGlow")));
    }
}

void AYaeLakeCharacter::BeginPlay()
{
    Super::BeginPlay();
    if (!Stand || !Jog || !WalkCycle || !LaunchCycle || !FallCycle || !LandCycle || !Spell || !Spiral || !GetMesh()->GetSkeletalMeshAsset())
    {
        UE_LOG(LogTemp, Error, TEXT("Missing lake assets, run SetupLakeAssets in the editor."));
        SetActorTickEnabled(false);
        return;
    }
    if (APlayerController* PC = GetWorld()->GetFirstPlayerController())
    {
        if (!PC->GetPawn()) { PC->Possess(this); }
        if (PC->GetPawn() == this)
        {
            PC->SetViewTarget(this);
            PC->SetControlRotation(FRotator(Elevation,0.,0.));
            if (PC->PlayerCameraManager)
            {
                PC->PlayerCameraManager->ViewPitchMin = -74.f;
                PC->PlayerCameraManager->ViewPitchMax = 8.f;
            }
            PC->SetInputMode(FInputModeGameOnly());
            PC->bShowMouseCursor = false;
        }
    }
#if WITH_EDITOR
    // In uncooked editor sessions an async alpha texture can initially be empty.
    // Resolve just the hero and vortex inputs before the first rendered pose.
    TArray<UTexture*> RequiredTextures;
    for (const TCHAR* Name : {TEXT("Hero/T_Hair"), TEXT("Hero/T_Skin"), TEXT("Hero/T_Face"), TEXT("Hero/T_Body"), TEXT("FX/T_WindNoise")})
    {
        const FString Path=FString(TEXT("/Game/YaeWind/"))+Name;
        if (UTexture* Texture=LoadObject<UTexture>(nullptr,*(Path+TEXT(".")+FPaths::GetCleanFilename(Path))))
        {
            RequiredTextures.Add(Texture);
        }
    }
    FTextureCompilingManager::Get().FinishCompilation(RequiredTextures);
    UE_LOG(LogTemp,Display,TEXT("Storm textures ready %d"),RequiredTextures.Num());
    // On a cold editor cache, don't draw the landscape with a temporary black material.
    TSet<UMaterialInterface*> LoadedPaint;
    for (UMaterialInterface* Paint : GetMesh()->GetMaterials()) { LoadedPaint.Add(Paint); }
    LoadedPaint.Add(Spiral);
    for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It)
    {
        UStaticMeshComponent* Scenery = It->GetStaticMeshComponent();
        if (Scenery && Scenery->IsVisible()) { LoadedPaint.Add(Scenery->GetMaterial(0)); }
    }
    for (UMaterialInterface* Paint : LoadedPaint)
    {
        if (Paint && !Paint->IsComplete()) { Paint->EnsureIsComplete(); }
    }
#endif
    ViewFilter = FSceneViewExtensions::NewExtension<FWindViewExtension>(GetWorld());
    Vortex = UMaterialInstanceDynamic::Create(Spiral, this);
    GetMesh()->SetAnimInstanceClass(ULakeMotionInstance::StaticClass());
    GetMesh()->SetComponentTickEnabled(false);
    Ink->SetLeaderPoseComponent(GetMesh(), true);
    Mirror->SetLeaderPoseComponent(GetMesh(), true);
    for (int32 Slot = 0; Slot < GetMesh()->GetNumMaterials(); ++Slot)
    {
        if (UMaterialInstanceDynamic* Skin = GetMesh()->CreateDynamicMaterialInstance(Slot))
        {
            Skin->SetVectorParameterValue(TEXT("KeyDir"), FLinearColor(-.43f,.47f,.87f));
        }
    }
    SampleHero(0.f);
#if !UE_BUILD_SHIPPING
    StartReview();
#endif
    UE_LOG(LogTemp, Display, TEXT("ShrineLake ready, player=%s. Idle %.2f, run %.2f, cast %.2f."),
        *GetNameSafe(GetController()), Stand->GetPlayLength(), Jog->GetPlayLength(), Spell->GetPlayLength());
}

void AYaeLakeCharacter::EndPlay(const EEndPlayReason::Type Reason)
{
    InstallMappings(false);
    ViewFilter.Reset();
    Super::EndPlay(Reason);
}

void AYaeLakeCharacter::InstallMappings(bool bAdd)
{
    APlayerController* PC = Cast<APlayerController>(GetController());
    if (!PC || !PC->GetLocalPlayer()) { return; }
    auto* Input = ULocalPlayer::GetSubsystem<UEnhancedInputLocalPlayerSubsystem>(PC->GetLocalPlayer());
    if (!Input) { return; }
    for (auto* Context : {LocomotionMap.Get(), MouseMap.Get(), AbilityMap.Get()})
    {
        if (!Context) { continue; }
        if (bAdd) { Input->AddMappingContext(Context, Context == AbilityMap ? 1 : 0); }
        else { Input->RemoveMappingContext(Context); }
    }
}

void AYaeLakeCharacter::SetupPlayerInputComponent(UInputComponent* IC)
{
    Super::SetupPlayerInputComponent(IC);
    auto* Input = Cast<UEnhancedInputComponent>(IC);
    if (!Input || !MoveInput || !JumpInput || !MouseInput || !WindInput || !PaceInput || !LookInput)
    {
        UE_LOG(LogTemp, Error, TEXT("Lake character missing Enhanced Input bindings"));
        return;
    }
    Input->BindAction(MoveInput, ETriggerEvent::Triggered, this, &AYaeLakeCharacter::Move);
    Input->BindAction(MouseInput, ETriggerEvent::Triggered, this, &AYaeLakeCharacter::Turn);
    Input->BindAction(LookInput, ETriggerEvent::Triggered, this, &AYaeLakeCharacter::Turn);
    Input->BindAction(JumpInput, ETriggerEvent::Started, this, &AYaeLakeCharacter::StartJump);
    Input->BindAction(JumpInput, ETriggerEvent::Completed, this, &ACharacter::StopJumping);
    Input->BindAction(PaceInput, ETriggerEvent::Started, this, &AYaeLakeCharacter::PaceDown);
    Input->BindAction(PaceInput, ETriggerEvent::Completed, this, &AYaeLakeCharacter::PaceUp);
    Input->BindAction(PaceInput, ETriggerEvent::Canceled, this, &AYaeLakeCharacter::PaceUp);
    Input->BindAction(WindInput, ETriggerEvent::Started, this, &AYaeLakeCharacter::ActivateSkill);
    InstallMappings(true);
    UE_LOG(LogTemp, Display, TEXT("Lake Enhanced Input ready: %s, %s, %s"),
        *GetNameSafe(LocomotionMap), *GetNameSafe(MouseMap), *GetNameSafe(AbilityMap));
}

void AYaeLakeCharacter::StartJump()
{
    if (!bCasting) { Jump(); }
}

void AYaeLakeCharacter::PaceDown()
{
    GetCharacterMovement()->MaxWalkSpeed = 235.f;
}

void AYaeLakeCharacter::PaceUp()
{
    GetCharacterMovement()->MaxWalkSpeed = 500.f;
}

void AYaeLakeCharacter::ActivateSkill()
{
    UE_LOG(LogTemp, Display, TEXT("Lake input: IA_WindCast started"));
    CastWind();
}

void AYaeLakeCharacter::Move(const FInputActionValue& Value)
{
    const FVector2D Stick = Value.Get<FVector2D>();
    MoveInView(Stick.Y, Stick.X);
}

void AYaeLakeCharacter::Turn(const FInputActionValue& Value)
{
    const FVector2D Look = Value.Get<FVector2D>();
    AddControllerYawInput(Look.X);
    AddControllerPitchInput(Look.Y);
}

void AYaeLakeCharacter::MoveInView(float Forward, float Right)
{
    if (bCasting || !GetController()) { return; }
    const FRotator Yaw(0, GetControlRotation().Yaw, 0);
    AddMovementInput(FRotationMatrix(Yaw).GetUnitAxis(EAxis::X), Forward);
    AddMovementInput(FRotationMatrix(Yaw).GetUnitAxis(EAxis::Y), Right);
}

void AYaeLakeCharacter::ReadControls()
{
    APlayerController* PC = Cast<APlayerController>(GetController());
    if (!PC) { return; }
    auto Press = [PC](FKey K){ return PC->WasInputKeyJustPressed(K); };
    if (Press(EKeys::V))
    {
        bHighView = !bHighView;
        FRotator View = PC->GetControlRotation();
        View.Pitch = bHighView ? HighElevation : Elevation;
        PC->SetControlRotation(View);
    }
    if (Press(EKeys::MouseScrollUp)) { Distance = FMath::Max(270., Distance-43.); }
    if (Press(EKeys::MouseScrollDown)) { Distance = FMath::Min(940., Distance+43.); }
}

void AYaeLakeCharacter::CastWind()
{
    if (bCasting || !GetCharacterMovement()->IsMovingOnGround()) { return; }
    bCasting = true;
    bLaunched = false;
    CastClock = 0.;
    GetCharacterMovement()->StopMovementImmediately();
    ConsumeMovementInputVector();
    bImpacted = false;
    ImpactClock = 0.;
    Progress = 0.;
    EffectTime = 0.;
    StartYaw = GetActorRotation().Yaw;
    AimYaw = GetControlRotation().Yaw;
    const FRotator Aim(0.,AimYaw,0.);
    CastBase = FTransform(Aim, GetMesh()->GetComponentLocation());
    TravelAxis = Aim.Vector();
    WindAudio->SetPitchMultiplier(CastRate);
    WindAudio->Play(0.f);
    UE_LOG(LogTemp, Display, TEXT("Lake cast started at %s"), *GetActorLocation().ToCompactString());
}

void AYaeLakeCharacter::UpdateCamera(float Dt)
{
    const double Pose = bCasting ? Smooth(0.,.62,CastClock)*Smooth(6.98,5.82,CastClock) : 0.;
    const double Raise = Pose*Smooth(3.89,3.05,CastClock);
    const double Out = Pose*Smooth(2.91,3.76,CastClock);
    const double T = bImpacted && bCasting ? CastClock-ImpactClock : 10.;
    const double Kick = Smooth(0.,.06,T)*Smooth(.54,.075,T);
    const double Zoom = (bHighView ? Distance*1.31 : Distance) + 72.*Raise + 78.*Out;
    Arm->TargetArmLength = FMath::FInterpTo(double(Arm->TargetArmLength), Zoom, double(Dt), 9.);
    // Shoulder framing opens the sightline past the player. Never attach the view to the projectile.
    const FVector Offset = FRotator(0., GetControlRotation().Yaw, 0.).RotateVector(
        FVector(0., Pose * (94. + 46.*Out), Raise*84. + Out*67.));
    Arm->TargetOffset = FVector(0,0,9.) + Offset + Kick * FVector(0., 3.*FMath::Sin(T*81.), 6.*FMath::Sin(T*62.));
    Lens->SetFieldOfView(63.f - 9.f*Out + 6.f*Kick);
}

void AYaeLakeCharacter::SampleHero(float Dt)
{
    const double Speed = GetVelocity().Size2D();
    const bool bAirborne = GetCharacterMovement()->IsFalling();
    if (bAirborne)
    {
        AirTime = bInAir ? AirTime + Dt : 0.;
    }
    else if (bInAir)
    {
        LandTime = 0.;
        Wakes.Add({FVector(GetActorLocation().X, GetActorLocation().Y, .7), Clock, 158.f});
    }
    else { LandTime += Dt; }
    bInAir = bAirborne;
    UAnimSequence* Motion = Stand;
    if (bCasting) { Motion = Spell; }
    else if (bInAir) { Motion = AirTime < .54 ? LaunchCycle.Get() : FallCycle.Get(); }
    else if (LandTime < (Speed>10. ? .14 : .60)) { Motion = LandCycle; }
    else if (Speed>9.)
    {
        const double Threshold = LastMotion == Jog ? 277. : 330.;
        Motion = Speed > Threshold ? Jog.Get() : WalkCycle.Get();
        
    }
    if (LastMotion != Motion)
    {
        BlendFrom = LastMotion;
        PriorSample = CurrentSample;
        TransitionTime = LastMotion ? 0. : 1.;
        LastMotion = Motion;
        Stride = 0.;
#if !UE_BUILD_SHIPPING
        UE_LOG(LogTemp, Display, TEXT("Lake motion %s speed %.0f"), *Motion->GetName(), Speed);
#endif
    }
    const double Frequency = Motion==Jog ? Speed/530. : Motion==WalkCycle ? Speed/264. : 1.;
    Stride += Dt * Frequency;
    TransitionTime += Dt;
    if (Motion==Spell) { CurrentSample = CastClock; }
    else if (Motion==LaunchCycle) { CurrentSample = FMath::Min(.86, .05+AirTime*1.5); }
    else if (Motion==LandCycle) { CurrentSample = LandTime; }
    else { CurrentSample = FMath::Fmod(Stride,double(Motion->GetPlayLength())); }
    const double BlendTime = Motion==LandCycle ? .095 : bInAir ? .125 : .145;
    const float Weight = float(Smooth(0.,BlendTime,TransitionTime));
    if (ULakeMotionInstance* LivePose = Cast<ULakeMotionInstance>(GetMesh()->GetAnimInstance()))
    {
        LivePose->SetSamples(Motion,CurrentSample,BlendFrom,PriorSample,Weight);
    }
    GetMesh()->TickAnimation(0.f,false);
    GetMesh()->RefreshBoneTransforms();
    const FVector Feet = GetMesh()->GetComponentLocation();
    Mirror->SetWorldLocation(FVector(Feet.X,Feet.Y,-Feet.Z-.08));
}

void AYaeLakeCharacter::Tick(float Dt)
{
    Super::Tick(Dt);
    Clock += Dt;
    if (bCasting)
    {
        CastClock += Dt * CastRate;
        if (CastClock <= .46+Dt*CastRate)
        {
            SetActorRotation(FRotator(0., StartYaw + FMath::FindDeltaAngleDegrees(StartYaw,AimYaw)*Smooth(0.,.44,CastClock),0.));
        }
        if (CastClock >= Duration)
        {
            bCasting = false;
            CastClock = 0.;
            UE_LOG(LogTemp, Display, TEXT("Lake cast complete"));
        }
    }
#if !UE_BUILD_SHIPPING
    if (bReview) { ReviewInput(); }
    else
#endif
    {
        ReadControls();
    }
    UpdateCamera(Dt);
    SampleHero(Dt);
    DrawSpell();
    DrawSurface(Dt);
#if !UE_BUILD_SHIPPING
    if (bReview) { Capture(); }
#endif
}