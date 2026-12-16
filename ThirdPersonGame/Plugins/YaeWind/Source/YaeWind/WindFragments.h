#pragma once
#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "WindFragments.generated.h"

class UProceduralMeshComponent;
class UStaticMeshComponent;

UCLASS(NotPlaceable,Transient)
class AWindFragments : public AActor
{
    GENERATED_BODY()
public:
    AWindFragments();
    void Shatter(UStaticMeshComponent* Part, FVector Center, FVector Forward,
                 UMaterialInterface* Paint, UMaterialInterface* Mirror);
    virtual void Tick(float Dt) override;

private:
    UPROPERTY() TObjectPtr<UProceduralMeshComponent> Pieces;
    UPROPERTY() TObjectPtr<UProceduralMeshComponent> Below;
    struct FChip
    {
        FVector Pivot, Velocity, Axis;
        double Spin, Delay;
        FTransform Pose;
    };
    double Age = 0.;
    TArray<FChip> Chips;
    TArray<int32> Cell;
    TArray<FVector> Rest, World;
    TArray<FVector2D> UV;
    TArray<FColor> Colors;
    void UpdatePoints();
};