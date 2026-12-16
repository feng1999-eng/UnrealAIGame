(event `Key|E`
  (params (Key :type "Key Structure"))
  (:`Pressed`
    (bind cast (`GameplayStatics.GetActorOfClass` "/Game/Runtime/VFX/WindVortex/BP_WindCast.BP_WindCast_C"))
    (if (`KismetSystemLibrary.IsValid` cast)
      (bind player (`LevelSequenceActor.GetSequencePlayer` cast))
      (if (and (not (`MovieSceneSequencePlayer.IsPlaying` player)) (<= (`/Game/Runtime/Combat/BPC_Combo.Cooldown` (`self.ActionSet`)) 0.0))
        (`Actor.K2_SetActorLocationAndRotation` cast (`self.K2_GetActorLocation`) (`self.K2_GetActorRotation`) false true)
        (set `/Game/Runtime/Combat/BPC_Combo.Cooldown` (`self.ActionSet`) 1.15)
        (`AnimInstance.PlaySlotAnimationAsDynamicMontage` (`SkeletalMeshComponent.GetAnimInstance` (`self.Mesh`)) "/Game/Runtime/Characters/Lynae/Animations/Combat/A_UAL_Heavy4.A_UAL_Heavy4" "DefaultSlot" 0.12 0.2 1.0 1 -1.0 0.0)
        (`MovieSceneSequencePlayer.Play` player)))))
