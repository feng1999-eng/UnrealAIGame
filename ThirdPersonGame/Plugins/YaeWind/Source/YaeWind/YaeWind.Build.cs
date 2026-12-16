using UnrealBuildTool;

public class YaeWind : ModuleRules
{
    public YaeWind(ReadOnlyTargetRules Target) : base(Target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PublicDependencyModuleNames.AddRange(new[] { "Core", "CoreUObject", "Engine" });
        PrivateDependencyModuleNames.AddRange(new[] { "InputCore", "EnhancedInput", "ProceduralMeshComponent", "Slate", "SlateCore", "RenderCore", "RHI" });
    }
}