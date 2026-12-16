#include "LakeMotionInstance.h"
#include "Animation/AnimInstanceProxy.h"
#include "Animation/AnimSequence.h"
#include "Animation/AnimNodeBase.h"
#include "Animation/AnimationPoseData.h"
#include "AnimationRuntime.h"

namespace
{
struct FLakeMotionProxy final : FAnimInstanceProxy
{
    explicit FLakeMotionProxy(UAnimInstance* Instance) : FAnimInstanceProxy(Instance) {}

    // The character owns these sequence assets for the lifetime of the proxy.
    UAnimSequence* Current = nullptr;
    UAnimSequence* Last = nullptr;
    double Time = 0., LastTime = 0.;
    float Weight = 1.f;

    virtual bool Evaluate(FPoseContext& Output) override
    {
        Output.ResetToRefPose();
        if (!Current) { return true; }
        FAnimationPoseData Result(Output);
        Current->GetAnimationPose(Result, FAnimExtractContext(Time));
        if (Last && Weight < 1.f)
        {
            FPoseContext Old(Output);
            Old.ResetToRefPose();
            FAnimationPoseData Source(Old);
            Last->GetAnimationPose(Source, FAnimExtractContext(LastTime));
            FAnimationRuntime::BlendTwoPosesTogetherInPlace(Result, Source, Weight);
        }
        return true;
    }
};
}

FAnimInstanceProxy* ULakeMotionInstance::CreateAnimInstanceProxy()
{
    return new FLakeMotionProxy(this);
}

void ULakeMotionInstance::DestroyAnimInstanceProxy(FAnimInstanceProxy* Proxy)
{
    delete static_cast<FLakeMotionProxy*>(Proxy);
}

void ULakeMotionInstance::SetSamples(UAnimSequence* First, double Time, UAnimSequence* Previous, double PreviousTime, float Alpha)
{
    auto& Data = GetProxyOnGameThread<FLakeMotionProxy>();
    Data.Current = First;
    Data.Time = Time;
    Data.Last = Previous;
    Data.LastTime = PreviousTime;
    Data.Weight = Alpha;
}