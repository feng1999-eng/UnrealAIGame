#include "WindFragments.h"
#include "YaeLakeCharacter.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/OverlapResult.h"
#include "EngineUtils.h"
#include "StaticMeshResources.h"
#include "Kismet/GameplayStatics.h"
#include "Sound/SoundWave.h"
#include "WindDrawing.h"

using namespace WindDrawing;
AWindFragments::AWindFragments()
{
    PrimaryActorTick.bCanEverTick = true;
    Pieces = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("FlyingStone"));
    SetRootComponent(Pieces);
    Below = CreateDefaultSubobject<UProceduralMeshComponent>(TEXT("Mirror"));
    Below->SetupAttachment(Pieces);
    Below->SetRelativeScale3D(FVector(1,1,-1));
    for (UProceduralMeshComponent* C : {Pieces.Get(),Below.Get()})
    {
        C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
        C->SetCanEverAffectNavigation(false);
        C->SetCastShadow(false);
        C->bVisibleInRayTracing=false;
    }
}

void AWindFragments::Shatter(UStaticMeshComponent* Part, FVector Center, FVector Forward,
                             UMaterialInterface* Paint, UMaterialInterface* Mirror)
{
    UStaticMesh* Mesh=Part->GetStaticMesh();
    FRandomStream Stream(GetTypeHash(Part->GetComponentLocation()));
    TMap<FIntVector,int32> Cells;
    TArray<int32> Indices;
    const FVector Origin=Part->Bounds.Origin;
    const double Size=FMath::Clamp(Part->Bounds.SphereRadius*.127,13.,77.);
    auto Piece = [&](const FVector& P)
    {
        // Perturb the cell boundaries so neighbouring faces break into irregular clusters.
        FVector V=(P-Origin)/Size;
        V+=FVector(FMath::Sin(V.Y*2.+V.Z),FMath::Cos(V.Z+V.X*2.),FMath::Sin(V.Y+V.X*3.))*.24;
        const FIntVector Key(FMath::FloorToInt(V.X),FMath::FloorToInt(V.Y),FMath::FloorToInt(V.Z));
        if (int32* Existing=Cells.Find(Key)) {return *Existing;}
        const int32 Index=Chips.AddDefaulted();
        Cells.Add(Key,Index);
        FChip& Chip=Chips[Index];
        Chip.Pivot=P;
        FVector D=(P-Center).GetSafeNormal2D()*.56 + Stream.VRand() + Forward*.34;
        D=D.GetSafeNormal2D();
        Chip.Velocity=D*Stream.FRandRange(310,1240)+FVector::UpVector*Stream.FRandRange(245,895);
        Chip.Axis=Stream.VRand();
        Chip.Spin=Stream.FRandRange(-13,13);
        Chip.Delay=FMath::Min(.14,FVector::Distance(Center,P)/5300.);
        return Index;
    };
    // Preserve exterior faces, add a darker fractured interior. Subdivide long beams
    // before assigning rigid cells so that they cannot remain a single giant triangle.
    auto Split = [&](auto&& Self, FVector A,FVector B,FVector C,FColor Color,int32 Depth)->void
    {
        if (Depth>0)
        {
            const double AB=(A-B).SizeSquared(),BC=(B-C).SizeSquared(),CA=(C-A).SizeSquared();
            if (FMath::Max3(AB,BC,CA)>Size*Size*5.)
            {
                if(BC>AB && BC>=CA){Swap(A,B);Swap(B,C);}
                else if(CA>AB && CA>BC){Swap(B,C);Swap(A,B);}
                const FVector M=(A+B)*.5;
                Self(Self,A,M,C,Color,Depth-1);
                Self(Self,M,B,C,Color,Depth-1);
                return;
            }
        }
        const FVector P=(A+B+C)/3.;
        const int32 K=Piece(P);
        const FVector N=FVector::CrossProduct(B-A,C-A).GetSafeNormal();
        const FVector Inner=P+N*FMath::Min(Size*.42,(A-B).Size()*.44);
        const FColor Inside(Color.R*.52,Color.G*.56,Color.B*.67,255);
        int I=Rest.Num();
        Rest.Append({A,B,C,Inner});
        Cell.Append({K,K,K,K});
        Colors.Append({Color,Color,Color,Inside});
        Indices.Append({I,I+1,I+2,I,I+3,I+1,I+1,I+3,I+2,I+2,I+3,I});
    };

    if (Mesh && Mesh->bAllowCPUAccess && Mesh->GetRenderData() && Mesh->GetRenderData()->LODResources.Num())
    {
        const FStaticMeshLODResources& Lod=Mesh->GetRenderData()->LODResources[0];
        const auto& Pos=Lod.VertexBuffers.PositionVertexBuffer;
        const auto& Col=Lod.VertexBuffers.ColorVertexBuffer;
        const auto Index=Lod.IndexBuffer.GetArrayView();
        const FTransform TM=Part->GetComponentTransform();
        auto At=[&](uint32 I){return TM.TransformPosition(FVector(Pos.VertexPosition(I)));};
        if (Index.Num()<=180000 && Pos.GetNumVertices()>0)
        {
            for(int32 I=0;I+2<Index.Num();I+=3)
            {
                uint32 V=Index[I];
                const FColor C=Col.GetNumVertices()>V ? Col.VertexColor(V) : Tint(0x747d91);
                Split(Split,At(V),At(Index[I+1]),At(Index[I+2]),C,4);
            }
        }
    }
    if (Rest.IsEmpty())
    {
        // Third-party meshes can be cooked without CPU buffers. Approximate their
        // volume with solid fragments rather than dereferencing unloaded GPU data.
        const FVector E=Part->Bounds.BoxExtent;
        for(int I=0;I<106;++I)
        {
            const FVector P=Origin+E*FVector(Stream.FRandRange(-1,1),Stream.FRandRange(-1,1),Stream.FRandRange(-1,1));
            Split(Split,P+Stream.VRand()*Size,P+Stream.VRand()*Size,P+Stream.VRand()*Size,
                Tint(I%2?0x47526a:0x81939e),0);
        }
    }
    UV.SetNumZeroed(Rest.Num());
    World=Rest;
    Pieces->SetMaterial(0,Paint);
    Below->SetMaterial(0,Mirror);
    for(UProceduralMeshComponent* C:{Pieces.Get(),Below.Get()})
    {
        C->CreateMeshSection(0,World,Indices,{},UV,Colors,{},false);
    }
    UE_LOG(LogTemp,Display,TEXT("Storm fracture %s cells=%d faces=%d"),*GetNameSafe(Mesh),Chips.Num(),Indices.Num()/3);
    SetLifeSpan(3.25f);
}

void AWindFragments::Tick(float Dt)
{
    Super::Tick(Dt);
    Age+=Dt;
    UpdatePoints();
}

void AWindFragments::UpdatePoints()
{
    for (FChip& C:Chips)
    {
        double T=FMath::Max(0.,Age-C.Delay);
        FVector P=C.Pivot+C.Velocity*T;
        P.Z-=490.*T*T;
        // One skip on the surface then sink. Analytic time keeps low-FPS impacts stable.
        const double Contact=(C.Velocity.Z+FMath::Sqrt(FMath::Square(C.Velocity.Z)+1960.*FMath::Max(0.,C.Pivot.Z)))/980.;
        if(T>Contact)
        {
            const double K=T-Contact;
            P-=C.Velocity.GetSafeNormal2D()*C.Velocity.Size2D()*K*.72;
            P.Z=K*(123.-467.*K);
        }
        const FQuat Q(C.Axis,T*C.Spin);
        const double Zoom=Smooth(3.03,1.55,T);
        C.Pose=FTransform(Q,P-Q.RotateVector(C.Pivot)*Zoom,FVector(Zoom));
    }
    for(int32 I=0;I<Rest.Num();++I){World[I]=Chips[Cell[I]].Pose.TransformPosition(Rest[I]);}
    for(UProceduralMeshComponent* C:{Pieces.Get(),Below.Get()})
    {
        C->UpdateMeshSection(0,World,{},UV,Colors,{});
    }
}

void AYaeLakeCharacter::ScatterProps(AActor* Direct)
{
    TArray<FOverlapResult> Hits;
    GetWorld()->OverlapMultiByObjectType(Hits,ImpactCenter,FQuat::Identity,
        FCollisionObjectQueryParams(FCollisionObjectQueryParams::AllObjects),
        FCollisionShape::MakeSphere(BlastRadius),FCollisionQueryParams(SCENE_QUERY_STAT(StormPulse),false,this));
    TSet<AStaticMeshActor*> Targets;
    TSet<FName> Groups;
    auto Include=[&](AActor* A)
    {
        AStaticMeshActor* S=Cast<AStaticMeshActor>(A);
        if(!S || S->ActorHasTag("WindProtected") || S->ActorHasTag("WindMirror")) {return;}
        for(FName Tag:S->Tags)
        {
            if(Tag.ToString().StartsWith(TEXT("Wind_"))) {Groups.Add(Tag);return;}
        }
        UStaticMeshComponent* C=S->GetStaticMeshComponent();
        // Permit ordinary small collision props placed in the map as well.
        if(C && C->IsVisible() && !S->IsHidden() && C->GetStaticMesh() &&
           (S->ActorHasTag("WindBreakable") || (C->Bounds.SphereRadius<=850. && C->Bounds.BoxExtent.Z>9.)))
        {
            Targets.Add(S);
        }
    };
    Include(Direct);
    for(const auto& HitResult:Hits) {Include(HitResult.GetActor());}
    if(Groups.Num())
    {
        BrokenGroups.Append(Groups);
        for(TActorIterator<AStaticMeshActor> It(GetWorld());It;++It)
        {
            for(FName Tag:It->Tags)
            {
                if(Groups.Contains(Tag)){Targets.Add(*It);break;}
            }
        }
    }

    int32 Count=0;
    for(AStaticMeshActor* S:Targets)
    {
        UStaticMeshComponent* Part=S->GetStaticMeshComponent();
        if(!S->IsHidden() && Part && Part->IsVisible() && Part->GetStaticMesh() && !S->ActorHasTag("WindMirror"))
        {
            if(AWindFragments* Bits=GetWorld()->SpawnActor<AWindFragments>())
            {
                Bits->Shatter(Part,ImpactCenter,TravelAxis,StonePaint,StoneMirror);
                ++Count;
            }
        }
        S->SetActorEnableCollision(false);
        S->SetActorHiddenInGame(true);
        S->Destroy();
    }
    if(Count && ShatterSound){UGameplayStatics::PlaySound2D(this,ShatterSound,.68f,CastRate);}
    UE_LOG(LogTemp,Display,TEXT("Storm destroyed props=%d including links=%d"),Count,Targets.Num());
}