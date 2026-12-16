#include "WindControls.h"
#include "WindStage.h"
#include "Styling/CoreStyle.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SSlider.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SConstraintCanvas.h"
#include "Widgets/Layout/SScaleBox.h"
#include "Widgets/SBoxPanel.h"
#include "Widgets/SOverlay.h"
#include "Widgets/Text/STextBlock.h"

namespace
{
const FLinearColor Berry = FLinearColor::FromSRGBColor(FColor(150, 55, 85));
const FLinearColor Plum = FLinearColor::FromSRGBColor(FColor(48, 40, 73));
const FLinearColor Milk(1.f, .98f, .96f, .86f);

FText LabelText(const TCHAR* Text)
{
    return FText::FromString(Text);
}
}

TSharedRef<SWidget> SWindControls::Button(TAttribute<FText> Label, TFunction<void()> Action, TAttribute<bool> Active)
{
    return SNew(SButton)
        .ButtonStyle(&ButtonStyle)
        .IsFocusable(false)
        .ContentPadding(FMargin(14, 9))
        .HAlign(HAlign_Center)
        .ButtonColorAndOpacity_Lambda([Active] { return Active.Get() ? Berry : Milk; })
        .OnClicked_Lambda([this, Action = MoveTemp(Action)]
        {
            if (Stage.IsValid()) { Action(); }
            return FReply::Handled();
        })
        [
            SNew(STextBlock)
            .Text(Label)
            .Font(FCoreStyle::GetDefaultFontStyle("Bold", 11))
            .ColorAndOpacity_Lambda([Active] { return Active.Get() ? FLinearColor::White : Plum; })
        ];
}

TSharedRef<SWidget> SWindControls::Timeline()
{
    const double Cues[] = {0., 1.25, 2.78, 3.5, 4.47, 5.6, 7.};
    const TCHAR* Labels[] = {TEXT("起势"), TEXT("凝聚"), TEXT("引臂"), TEXT("出手"), TEXT("爆发"), TEXT("收势")};
    TSharedRef<SConstraintCanvas> Marks = SNew(SConstraintCanvas);
    for (int32 I = 0; I < UE_ARRAY_COUNT(Labels); ++I)
    {
        const double At = Cues[I], Next = Cues[I + 1];
        Marks->AddSlot()
            .Anchors(FAnchors(At / 7., 0.f))
            .Alignment(FVector2D(0, 0))
            .Offset(FMargin(0, 0, 45, 23))
            [
                SNew(SButton)
                .ButtonStyle(FCoreStyle::Get(), "NoBorder")
                .IsFocusable(false)
                .ContentPadding(FMargin(0))
                .OnClicked_Lambda([this, At]
                {
                    if (Stage.IsValid()) { Stage->SeekWind(At); }
                    return FReply::Handled();
                })
                [
                    SNew(STextBlock)
                    .Text(LabelText(Labels[I]))
                    .Font(FCoreStyle::GetDefaultFontStyle("Regular", 10))
                    .ColorAndOpacity_Lambda([this, At, Next]
                    {
                        return Stage.IsValid() && Stage->Time >= At && Stage->Time < Next ? Berry : Plum;
                    })
                ]
            ];
    }

    return SNew(SVerticalBox)
        + SVerticalBox::Slot().AutoHeight()
        [
            SNew(SSlider)
            .Style(&TimelineStyle)
            .IsFocusable(false)
            .MinValue(0.f).MaxValue(7.f)
            .SliderBarColor(FLinearColor(.69f, .65f, .71f))
            .SliderHandleColor(Berry)
            .Value_Lambda([this] { return Stage.IsValid() ? float(Stage->Time) : 0.f; })
            .OnValueChanged_Lambda([this](float Seconds)
            {
                if (Stage.IsValid()) { Stage->SeekWind(Seconds); }
            })
        ]
        + SVerticalBox::Slot().AutoHeight().Padding(5, 0)
        [
            SNew(SBox).HeightOverride(23)[Marks]
        ];
}

void SWindControls::Construct(const FArguments& Args, AWindStage* InStage)
{
    Stage = InStage;
    ButtonStyle.SetNormal(FSlateRoundedBoxBrush(FLinearColor::White, 8.f))
        .SetHovered(FSlateRoundedBoxBrush(FLinearColor(.88f, .88f, .95f), 8.f))
        .SetPressed(FSlateRoundedBoxBrush(FLinearColor(.72f, .72f, .8f), 8.f));

    const FSlateRoundedBoxBrush Rail(FLinearColor::White, 2.f, FVector2f(6, 4));
    const FSlateRoundedBoxBrush Knob(FLinearColor::White, 6.f, FVector2f(12, 12));
    TimelineStyle.SetNormalBarImage(Rail).SetHoveredBarImage(Rail)
        .SetNormalThumbImage(Knob).SetHoveredThumbImage(Knob).SetBarThickness(4.f);

    using EView = AWindStage::EView;
    auto ViewButton = [this](const TCHAR* Label, EView Mode)
    {
        return Button(LabelText(Label), [this, Mode] { Stage->View = Mode; },
            TAttribute<bool>::CreateLambda([this, Mode] { return Stage.IsValid() && Stage->View == Mode; }));
    };
    const auto Playback = TAttribute<FText>::CreateLambda([this]
    {
        return LabelText(Stage.IsValid() && Stage->bPlaying ? TEXT("暂停") : TEXT("播放"));
    });
    const auto Speed = TAttribute<FText>::CreateLambda([this]
    {
        const double Rate = Stage.IsValid() ? Stage->Speed : 1.;
        return Rate == .25 ? LabelText(TEXT("0.25×")) : FText::FromString(FString::Printf(TEXT("%.1f×"), Rate));
    });

    TSharedRef<SHorizontalBox> Modes = SNew(SHorizontalBox);
    Modes->AddSlot().AutoWidth()[ViewButton(TEXT("演出"), EView::Show)];
    Modes->AddSlot().AutoWidth().Padding(5,0)[ViewButton(TEXT("俯视"), EView::Top)];
    Modes->AddSlot().AutoWidth()[ViewButton(TEXT("自由视角"), EView::Orbit)];
    Modes->AddSlot().AutoWidth().Padding(5,0)
    [
        Button(LabelText(TEXT("特效")), [this] { Stage->bShowEffect = !Stage->bShowEffect; },
            TAttribute<bool>::CreateLambda([this] { return Stage.IsValid() && Stage->bShowEffect; }))
    ];
    Modes->AddSlot().AutoWidth()
    [
        Button(LabelText(TEXT("音效")), [this] { Stage->ToggleSound(); },
            TAttribute<bool>::CreateLambda([this] { return Stage.IsValid() && Stage->bSound; }))
    ];

    TSharedRef<SHorizontalBox> Transport = SNew(SHorizontalBox);
    Transport->AddSlot().AutoWidth().VAlign(VAlign_Center)
    [
        Button(Playback, [this] { Stage->TogglePlayback(); }, true)
    ];
    Transport->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(6,0)
    [
        Button(LabelText(TEXT("重播")), [this] { Stage->CastWind(); })
    ];
    Transport->AddSlot().FillWidth(1).VAlign(VAlign_Center).Padding(10,0)
    [
        Timeline()
    ];
    Transport->AddSlot().AutoWidth().VAlign(VAlign_Center).Padding(4,0)
    [
        SNew(SBox).WidthOverride(62)
        [
            SNew(STextBlock)
            .Font(FCoreStyle::GetDefaultFontStyle("Regular", 11))
            .ColorAndOpacity(Plum)
            .Text_Lambda([this] {
                return FText::FromString(FString::Printf(TEXT("%.2f s"), Stage.IsValid() ? Stage->Time : 0.));
            })
        ]
    ];
    Transport->AddSlot().AutoWidth().VAlign(VAlign_Center)
    [
        Button(Speed, [this] { Stage->CycleSpeed(); })
    ];

    ChildSlot
    [
        SNew(SOverlay)
        + SOverlay::Slot().HAlign(HAlign_Left).VAlign(VAlign_Top).Padding(40,30)
        [
            SNew(SVerticalBox)
            + SVerticalBox::Slot().AutoHeight()
            [
                SNew(STextBlock).Text(LabelText(TEXT("八重神子　/　术式 01")))
                .Font(FCoreStyle::GetDefaultFontStyle("Bold", 10)).ColorAndOpacity(Berry)
            ]
            + SVerticalBox::Slot().AutoHeight().Padding(0,4)
            [
                SNew(STextBlock).Text(LabelText(TEXT("螺旋手里剑")))
                .Font(FCoreStyle::GetDefaultFontStyle("Bold", 25)).ColorAndOpacity(Plum)
            ]
        ]
        + SOverlay::Slot().HAlign(HAlign_Right).VAlign(VAlign_Top).Padding(196,30,40,0)
        [
            SNew(SScaleBox).Stretch(EStretch::ScaleToFit).StretchDirection(EStretchDirection::DownOnly)[Modes]
        ]
        + SOverlay::Slot().HAlign(HAlign_Center).VAlign(VAlign_Bottom).Padding(16,0,16,20)
        [
            SNew(SScaleBox).Stretch(EStretch::ScaleToFit).StretchDirection(EStretchDirection::DownOnly)
            [
                SNew(SBox).WidthOverride(870)
                [
                    SNew(SBorder).BorderImage(&Panel).BorderBackgroundColor(Milk)
                    .Padding(FMargin(14, 9))[Transport]
                ]
            ]
        ]
    ];
}