#pragma once

#include "CoreMinimal.h"
#include "ProceduralMeshComponent.h"

class UMaterialInstanceDynamic;
namespace WindDrawing
{
// Both the freely controlled character and the reference take use the same
// shader and stroke equations. In the lake world the trail has its own path.
void RenderWind(double Seconds, const FVector& Center, FQuat Facing,
                TFunctionRef<UProceduralMeshComponent*(FName)> Layer,
                UMaterialInstanceDynamic* Shader, UMaterialInstanceDynamic* Sheet,
                bool bUseAtlas, bool bShowEffect, bool bWorldTrail, double WorldScale = 1.);

constexpr double Cm = 7.74977827706498;
constexpr double Release = 3.50;
constexpr double Hit = 4.47;
constexpr double Duration = 7.0;

inline double Smooth(double A, double B, double X)
{
    const double U = FMath::Clamp((X - A) / (B - A), 0., 1.);
    return U * U * (3. - 2. * U);
}

inline double Fract(double X)
{
    return X - FMath::FloorToDouble(X);
}

inline FColor Tint(uint32 Hex, double Alpha = 1.)
{
    FColor Color(Hex >> 16, (Hex >> 8) & 255, Hex & 255);
    Color = FLinearColor::FromSRGBColor(Color).ToFColor(false);
    Color.A = FMath::RoundToInt(FMath::Clamp(Alpha, 0., 1.) * 255.);
    return Color;
}

// The local Y/Z plane is the drawing surface. The parent component supplies
// the camera basis, so even the moving strokes respect the character depth.
struct FBatch
{
    TArray<FVector> Points;
    TArray<FVector2D> UVs;
    TArray<FColor> Colors;
    TArray<int32> Triangles;

    void Quad(FVector Center, FVector HalfRight, FVector HalfUp, FColor Color, double Top = 0.)
    {
        int32 I = Points.Num();
        Points.Append({ Center - HalfRight + HalfUp, Center + HalfRight + HalfUp,
                        Center - HalfRight - HalfUp, Center + HalfRight - HalfUp });
        UVs.Append({ {0., Top}, {1., Top}, {0., 1.}, {1., 1.} });
        Colors.Append({ Color, Color, Color, Color });
        Triangles.Append({ I, I+1, I+2, I+1, I+3, I+2 });
    }

    void Billboard(double Width, double Height, FColor Color = FColor::White, double Top = 0.)
    {
        Quad(FVector::ZeroVector, FVector(0, Width * .5, 0), FVector(0, 0, Height * .5), Color, Top);
    }

    void Ground(FVector Center, double Width, double Depth, FColor Color)
    {
        Quad(Center, FVector(0, Width * .5, 0), FVector(Depth * .5, 0, 0), Color);
    }

    void Submit(UProceduralMeshComponent* Mesh, bool bFixedTopology = true) const
    {
        Mesh->SetVisibility(!Points.IsEmpty());
        if (Points.IsEmpty())
        {
            return;
        }
        const FProcMeshSection* Section = Mesh->GetProcMeshSection(0);
        if (bFixedTopology && Section && Section->ProcVertexBuffer.Num() == Points.Num())
        {
            Mesh->UpdateMeshSection(0, Points, {}, UVs, Colors, {});
        }
        else
        {
            Mesh->CreateMeshSection(0, Points, Triangles, {}, UVs, Colors, {}, false);
        }
    }
};
}