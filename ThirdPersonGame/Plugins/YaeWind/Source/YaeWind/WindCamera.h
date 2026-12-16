#pragma once

#include "CoreMinimal.h"
#include "SceneView.h"
#include "SceneViewExtension.h"

// Thin animated ink should not be blended with strokes from earlier frames.
// Scope this to the active world so other levels retain their own AA settings.
class FWindViewExtension final : public FWorldSceneViewExtension
{
public:
    FWindViewExtension(const FAutoRegister& AutoReg, UWorld* World)
        : FWorldSceneViewExtension(AutoReg, World) {}

    virtual void SetupView(FSceneViewFamily& Family, FSceneView& SceneView) override
    {
        SceneView.AntiAliasingMethod = AAM_FXAA;
        SceneView.PrimaryScreenPercentageMethod = EPrimaryScreenPercentageMethod::SpatialUpscale;
    }
};

inline void SetWindExposure(FPostProcessSettings& PP)
{
    PP.bOverride_AutoExposureMethod = true;
    PP.AutoExposureMethod = AEM_Manual;
    PP.bOverride_AutoExposureApplyPhysicalCameraExposure = true;
    PP.AutoExposureApplyPhysicalCameraExposure = false;
    PP.bOverride_AutoExposureBias = true;
    PP.AutoExposureBias = 0;
    PP.bOverride_LocalExposureHighlightContrastScale = true;
    PP.LocalExposureHighlightContrastScale = 1;
    PP.bOverride_LocalExposureShadowContrastScale = true;
    PP.LocalExposureShadowContrastScale = 1;
    PP.bOverride_ToneCurveAmount = true;
    PP.ToneCurveAmount = 0;
    PP.bOverride_ExpandGamut = true;
    PP.ExpandGamut = 0;
    PP.bOverride_VignetteIntensity = true;
    PP.VignetteIntensity = 0;
    PP.bOverride_BloomIntensity = true;
    PP.BloomIntensity = 0;
    PP.bOverride_MotionBlurAmount = true;
    PP.MotionBlurAmount = 0;
}