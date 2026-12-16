#pragma once

#include "CoreMinimal.h"
#include "Brushes/SlateRoundedBoxBrush.h"
#include "Widgets/SCompoundWidget.h"

class AWindStage;

class SWindControls : public SCompoundWidget
{
public:
    SLATE_BEGIN_ARGS(SWindControls) {}
    SLATE_END_ARGS()
    void Construct(const FArguments& Args, AWindStage* InStage);

private:
    TWeakObjectPtr<AWindStage> Stage;
    FButtonStyle ButtonStyle;
    FSliderStyle TimelineStyle;
    FSlateRoundedBoxBrush Panel{FLinearColor::White, 15.f};

    TSharedRef<SWidget> Button(TAttribute<FText> Label, TFunction<void()> Action,
                               TAttribute<bool> Active = false);
    TSharedRef<SWidget> Timeline();
};