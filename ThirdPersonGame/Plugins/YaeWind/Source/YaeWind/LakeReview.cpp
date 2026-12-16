#include "YaeLakeCharacter.h"

#if !UE_BUILD_SHIPPING
#include "WindDrawing.h"
#include "Misc/App.h"
#include "Misc/CommandLine.h"
#include "Misc/Paths.h"
#include "UnrealClient.h"
#include "GameFramework/PlayerController.h"
#include "InputKeyEventArgs.h"

using namespace WindDrawing;

// Optional regression pass. It drives the same character and camera as input,
// then writes the actual game viewport. No playback or UI runs in normal play.
void AYaeLakeCharacter::StartReview()
{
    if (!FParse::Value(FCommandLine::Get(), TEXT("LakeCaptureStep="), ReviewStep) || ReviewStep <= 0) { return; }
    bReview = true;
    FApp::SetFixedDeltaTime(1./60.);
    FApp::SetUseFixedTimeStep(true);
    ReviewDir = FPaths::ConvertRelativePathToFull(FPaths::ProjectSavedDir() / TEXT("LakeFrames") /
        FDateTime::Now().ToString(TEXT("%Y%m%d-%H%M%S")));
    IFileManager::Get().MakeDirectory(*ReviewDir, true);
    UE_LOG(LogTemp, Display, TEXT("Lake frames: %s"), *ReviewDir);
}

void AYaeLakeCharacter::ReviewInput()
{
    double T = ReviewFrame / 60.;
    Heading = -14.*Smooth(.26,1.62,T) + 32.*Smooth(1.72,3.05,T) - 23.*Smooth(3.3,6.3,T) +
              18.*Smooth(7.2,9.4,T) + 57.*Smooth(9.75,11.9,T);
    Elevation = -4.8-6.*Smooth(.93,1.62,T) + 6.*Smooth(2.49,3.18,T) - 8.*Smooth(6.49,7.94,T);
    // Aim repeats reproducibly at the sun ward, arch or an unobstructed lane.
    double Yaw=0.;
    if (FParse::Value(FCommandLine::Get(),TEXT("StormYaw="),Yaw))
    {
        Heading = Yaw-14.*Smooth(1.06,2.69,T) + 14.*Smooth(2.79,4.06,T) + 6.*Smooth(6.39,8.04,T);
        Elevation = -4.8 - 6.*Smooth(3.07,4.35,T) + 6.4*Smooth(6.10,7.48,T);
        if (T>8.08) { Heading -= 6.*Smooth(8.08,8.67,T); }
    }
    if (GetController())
    {
        GetController()->SetControlRotation(FRotator(bHighView ? HighElevation : Elevation,Heading,0));
    }
    // Exercise the player's real Enhanced Input mappings, including the
    // negative test that neither Q nor primary click should start the cast.
    if (APlayerController* PC = Cast<APlayerController>(GetController()))
    {
        auto Button = [this,PC](int32 Down, int32 Up, const FKey& Key)
        {
            if (ReviewFrame!=Down && ReviewFrame!=Up) { return; }
            const bool Press = ReviewFrame==Down;
            PC->InputKey(FInputKeyEventArgs(nullptr, FInputDeviceId::CreateFromInternalId(0),
                Key, Press ? IE_Pressed : IE_Released, Press ? 1.f : 0.f, false, FPlatformTime::Cycles64()));
        };
        Button(10,13,EKeys::Q);
        Button(19,21,EKeys::LeftMouseButton);
        if (!FParse::Param(FCommandLine::Get(),TEXT("StormTest")))
        {
            Button(51,94,EKeys::LeftShift);
            Button(59,166,EKeys::D);
            Button(59,112,EKeys::W);
            Button(191,201,EKeys::R);
            Button(627,734,EKeys::W);
            Button(635,641,EKeys::SpaceBar);
            Button(746,781,EKeys::A);
            Button(755,789,EKeys::S);
            if (ReviewFrame==730) { bHighView = true; }
        }
        else
        {
            Button(56,66,EKeys::R);
            if (FParse::Param(FCommandLine::Get(),TEXT("StormRepeat")))
            {
                Button(525,535,EKeys::R);
            }
            else
            {
                Button(503,620,EKeys::W);
                Button(519,525,EKeys::SpaceBar);
            }
        }
    }
}

void AYaeLakeCharacter::Capture()
{
    const int32 Frames = FParse::Param(FCommandLine::Get(),TEXT("StormRepeat")) ? 990 :
        FParse::Param(FCommandLine::Get(),TEXT("StormTest")) ? 660 : 810;
    if (ReviewFrame >= Frames)
    {
        SetActorTickEnabled(false);
        UE_LOG(LogTemp, Display, TEXT("Lake capture complete"));
        FGenericPlatformMisc::RequestExit(false);
        return;
    }
    if (ReviewFrame >= 0 && ReviewFrame % ReviewStep == 0)
    {
        if (ReviewFrame % 60 == 0)
        {
            UE_LOG(LogTemp, Display, TEXT("Lake frame %d pos %s yaw %.1f cast %.3f"), ReviewFrame,
                *GetActorLocation().ToCompactString(), GetActorRotation().Yaw, CastClock);
        }
        const FString File = ReviewDir / FString::Printf(TEXT("%04d.png"), ReviewFrame / ReviewStep);
        FScreenshotRequest::RequestScreenshot(File,false,false);
    }
    ++ReviewFrame;
}
#endif