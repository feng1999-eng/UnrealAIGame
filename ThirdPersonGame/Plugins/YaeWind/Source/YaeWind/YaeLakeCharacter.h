#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "YaeLakeCharacter.generated.h"

namespace WindDrawing { struct FBatch; }
class ISceneViewExtension;
class UAnimSequence;
class UInputAction;
class UInputMappingContext;
struct FInputActionValue;
class UAudioComponent;
class USoundWave;
class UCameraComponent;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class UProceduralMeshComponent;
class USpringArmComponent;

// A possessed character, with no dependency on the reference map or its UI.
UCLASS()
class YAEWIND_API AYaeLakeCharacter : public ACharacter
{
    GENERATED_BODY()

public:
    AYaeLakeCharacter();
    virtual void BeginPlay() override;
    virtual void Tick(float DeltaSeconds) override;
    virtual void EndPlay(const EEndPlayReason::Type Reason) override;
    virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

    UFUNCTION(CallInEditor, BlueprintCallable, Category="Yae")
    void SetupLakeAssets();

    UFUNCTION(BlueprintCallable, Category="Yae")
    void CastWind();

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Yae", meta=(ClampMin="500", ClampMax="7000", Units="cm"))
    float WindRange = 3800.f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Yae", meta=(ClampMin="180", ClampMax="1200", Units="cm"))
    float BlastRadius = 620.f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Yae", meta=(ClampMin="1600", ClampMax="6000", Units="cm/s"))
    float TravelSpeed = 2600.f;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category="Yae", meta=(ClampMin=".25", ClampMax="3"))
    float CastRate = 1.f;

    UPROPERTY(BlueprintReadOnly, Transient, Category="Yae")
    bool bCasting = false;

private:
    UPROPERTY(VisibleAnywhere, Category="Camera")
    TObjectPtr<USpringArmComponent> Arm;
    UPROPERTY(VisibleAnywhere, Category="Camera")
    TObjectPtr<UCameraComponent> Lens;
    UPROPERTY(VisibleAnywhere, Category="Yae")
    TObjectPtr<USkeletalMeshComponent> Ink;
    UPROPERTY(VisibleAnywhere, Category="Yae")
    TObjectPtr<USkeletalMeshComponent> Mirror;
    UPROPERTY(VisibleAnywhere, Category="Yae")
    TObjectPtr<UAudioComponent> WindAudio;
    UPROPERTY()
    TObjectPtr<USoundWave> BurstSound;
    UPROPERTY()
    TObjectPtr<USoundWave> ShatterSound;
    UPROPERTY()
    TObjectPtr<UMaterialInterface> StonePaint;
    UPROPERTY()
    TObjectPtr<UMaterialInterface> StoneMirror;
    UPROPERTY()
    TMap<FName,TObjectPtr<UProceduralMeshComponent>> WindPasses;
    UPROPERTY(EditAnywhere, Category="Yae")
    TObjectPtr<UAnimSequence> Stand;
    UPROPERTY(EditAnywhere, Category="Yae")
    TObjectPtr<UAnimSequence> Jog;
    UPROPERTY(EditAnywhere, Category="Yae")
    TObjectPtr<UAnimSequence> WalkCycle;
    UPROPERTY(EditAnywhere, Category="Yae")
    TObjectPtr<UAnimSequence> LaunchCycle;
    UPROPERTY(EditAnywhere, Category="Yae")
    TObjectPtr<UAnimSequence> FallCycle;
    UPROPERTY(EditAnywhere, Category="Yae")
    TObjectPtr<UAnimSequence> LandCycle;
    UPROPERTY(EditAnywhere, Category="Yae|Input")
    TObjectPtr<UInputMappingContext> LocomotionMap;
    UPROPERTY(EditAnywhere, Category="Yae|Input")
    TObjectPtr<UInputMappingContext> MouseMap;
    UPROPERTY(EditAnywhere, Category="Yae|Input")
    TObjectPtr<UInputMappingContext> AbilityMap;
    UPROPERTY(EditAnywhere, Category="Yae|Input")
    TObjectPtr<UInputAction> MoveInput;
    UPROPERTY(EditAnywhere, Category="Yae|Input")
    TObjectPtr<UInputAction> LookInput;
    UPROPERTY(EditAnywhere, Category="Yae|Input")
    TObjectPtr<UInputAction> MouseInput;
    UPROPERTY(EditAnywhere, Category="Yae|Input")
    TObjectPtr<UInputAction> JumpInput;
    UPROPERTY(EditAnywhere, Category="Yae|Input")
    TObjectPtr<UInputAction> WindInput;
    UPROPERTY(EditAnywhere, Category="Yae|Input")
    TObjectPtr<UInputAction> PaceInput;
    UPROPERTY(EditAnywhere, Category="Yae")
    TObjectPtr<UAnimSequence> Spell;
    UPROPERTY()
    TObjectPtr<UMaterialInterface> Spiral;
    UPROPERTY(Transient)
    TObjectPtr<UMaterialInstanceDynamic> Vortex;
    UPROPERTY(Transient)
    TObjectPtr<UAnimSequence> LastMotion;
    UPROPERTY(Transient)
    TObjectPtr<UAnimSequence> BlendFrom;
    double CurrentSample = 0., PriorSample = 0., TransitionTime = 0.;
    double AirTime = 0., LandTime = 10.;
    bool bInAir = false;
    TSharedPtr<ISceneViewExtension, ESPMode::ThreadSafe> ViewFilter;

    double Clock = 0., CastClock = 0., Stride = 0.;
    double Heading = 0., Elevation = -4.8, HighElevation = -46., Distance = 462.;
    bool bHighView = false;
    bool bLaunched = false;
    bool bImpacted = false;
    double StartYaw = 0., AimYaw = 0., ImpactClock = 0., FlightTime = 0., Progress = 0.;
    FVector PreviousPoint, ImpactCenter;
    // Phase time remaps arbitrary contact distance to the source shader's burst.
    double EffectTime = 0.;
    TSet<FName> BrokenGroups;
    void HitWind(const FVector& Point, AActor* Direct);
    void ScatterProps(AActor* Direct);
    void DrawBlades(const FVector& P, WindDrawing::FBatch& Air);
    void DrawShock(const FVector& P, WindDrawing::FBatch& Air);
    FVector LaunchPoint = FVector::ZeroVector;
    FVector Destination = FVector::ZeroVector;
    FVector TravelAxis = FVector::ForwardVector;
    FTransform CastBase;
    struct FWake
    {
        FVector Point;
        double Birth;
        float Radius;
    };
    TArray<FWake> Wakes;
    double NextFootfall = 0.;
    int32 FootIndex = 0;

    void Move(const FInputActionValue& Value);
    void Turn(const FInputActionValue& Value);
    void PaceDown();
    void PaceUp();
    void StartJump();
    void ActivateSkill();
    void InstallMappings(bool bAdd);
    void MoveInView(float Forward, float Right);
    void ReadControls();
    void UpdateCamera(float Dt);
    void SampleHero(float Dt);
    void DrawSurface(float Dt);
    void DrawSpell();
    void DrawTrails(const FVector& P);
    FVector FlightAt(double U) const;
    UProceduralMeshComponent* Layer(FName Name) const;
#if !UE_BUILD_SHIPPING
    int32 ReviewStep = 0, ReviewFrame = -36;
    bool bReview = false;
    FString ReviewDir;
    void StartReview();
    void ReviewInput();
    void Capture();
#endif
};