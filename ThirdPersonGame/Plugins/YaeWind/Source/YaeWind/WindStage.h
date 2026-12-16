#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "GameFramework/GameModeBase.h"
#include "WindStage.generated.h"

class ISceneViewExtension;
class SWindControls;
class UAudioComponent;
class UCameraComponent;
class UMaterialInstanceDynamic;
class UProceduralMeshComponent;
class USkeletalMeshComponent;

UCLASS()
class YAEWIND_API AWindStageMode : public AGameModeBase
{
    GENERATED_BODY()

public:
    AWindStageMode();
};

// Independent of the gameplay character. Position, animation, sound and the
// view are all sampled from the same seven-second demonstration timeline.
UCLASS()
class YAEWIND_API AWindStage : public AActor
{
    GENERATED_BODY()

public:
    AWindStage();
    virtual void BeginPlay() override;
    virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;
    virtual void Tick(float DeltaSeconds) override;

    UFUNCTION(CallInEditor, BlueprintCallable, Category = "Wind")
    void PrepareStage();

    UFUNCTION(BlueprintCallable, Category = "Wind")
    void CastWind();

    UFUNCTION(BlueprintCallable, Category = "Wind")
    void SeekWind(double Seconds);

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Wind")
    bool bLoop = true;

    UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Wind")
    bool bUseAtlas = false;

private:
    enum class EView { Show, Top, Orbit };

    UPROPERTY(VisibleAnywhere, Category = "Wind")
    TObjectPtr<UCameraComponent> Lens;

    UPROPERTY(VisibleAnywhere, Category = "Wind")
    TObjectPtr<USkeletalMeshComponent> Hero;

    UPROPERTY(VisibleAnywhere, Category = "Wind")
    TObjectPtr<USkeletalMeshComponent> Outline;

    UPROPERTY(VisibleAnywhere, Category = "Wind")
    TObjectPtr<UAudioComponent> Audio;

    UPROPERTY()
    TMap<FName, TObjectPtr<UProceduralMeshComponent>> StageLayers;

    UPROPERTY()
    TObjectPtr<UMaterialInterface> SheetMaterial;

    UPROPERTY()
    TObjectPtr<UMaterialInterface> WindMaterial;

    UPROPERTY(Transient)
    TObjectPtr<UMaterialInstanceDynamic> Shader;

    UPROPERTY(Transient)
    TObjectPtr<UMaterialInstanceDynamic> Sheet;

    UPROPERTY(Transient)
    TArray<TObjectPtr<UMaterialInstanceDynamic>> CelMaterials;

    UPROPERTY(Transient)
    TObjectPtr<APlayerController> Viewer;

    friend class SWindControls;
    TSharedPtr<SWindControls> Controls;
    TSharedPtr<ISceneViewExtension, ESPMode::ThreadSafe> WindView;

    EView View = EView::Show;
    bool bPlaying = true;
    bool bShowEffect = true;
    bool bSound = true;
    double Time = 0;
    double Speed = 1;
    double OrbitAzimuth = -.794;
    double OrbitPitch = .147;
    double OrbitHeight = 39.13;

    UProceduralMeshComponent* Layer(FName Name) const;
    void DrawFrame(double Seconds);
    void DrawCamera(double Seconds, double Aspect);
    void DrawLake(double Seconds, double Aspect);
    void DrawWind(double Seconds, const FVector& Center);
    void UpdateInput(double DeltaSeconds);
    void TogglePlayback();
    void ToggleSound();
    void CycleSpeed();
    void SyncSound();

#if !UE_BUILD_SHIPPING
    // Optional deterministic frame export for comparison with the source.
    int32 CaptureRate = 0;
    int32 CaptureStep = 1;
    int32 CaptureFrame = -30;
    FString CaptureDir;
    void CaptureNext();
#endif
};