#pragma once

#include "CoreMinimal.h"
#include "Animation/AnimInstance.h"
#include "LakeMotionInstance.generated.h"

class UAnimSequence;

// Sample both movement and the precisely timed spell on the original skeleton.
UCLASS(Transient)
class YAEWIND_API ULakeMotionInstance : public UAnimInstance
{
    GENERATED_BODY()
public:
    void SetSamples(UAnimSequence* First, double Time, UAnimSequence* Previous, double PreviousTime, float Alpha);
    virtual FAnimInstanceProxy* CreateAnimInstanceProxy() override;
    virtual void DestroyAnimInstanceProxy(FAnimInstanceProxy* Proxy) override;
};