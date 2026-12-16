# 动作、特效和技术参考

[返回项目](../README.md)

这里保存前期原型的精选副本，方便在单独的游戏项目里查看动作、打击节奏和制作方法。原项目继续作为历史来源。先确定俯视镜头、动作窗口和可读性，再决定哪些形状值得在 UE 中重做。

| 内容 | 可直接查看 | 可编辑或可追溯的来源 |
|---|---|---|
| 三维网页的霜落第二版 | [霜落录像](FrostSword/v2/Frostfall.mp4) | [Three.js 源包](FrostSword/v2/Frostfall-v2.zip) |
| 三维网页的万剑归宗 | [万剑归宗录像](FrostSword/Wanjian/Wanjian.mp4) | [Three.js 源包](FrostSword/Wanjian/Wanjian.zip) |
| Unity 组合演示 | [两招连续录像](SwordArts/Review/SwordArts.mp4) | [当时的 Unity 与 Blender 源包](SwordArts/SwordArts-Source.zip)　[游戏版 Blender 文件](SwordArts/Blender/SwordArts_Game.blend) |
| 原版性能记录 | [Mac 单实例测试](SwordArts/PERFORMANCE.md) | [完整场景采样](SwordArts/Review/Final/metrics.csv)　[特效采样](SwordArts/Review/FX/metrics.csv)　[结果汇总](SwordArts/Review/Results.json) |
| 分级战斗主体 | [MyUnityGas 三档主体原始说明](Design/01-三档战斗主体.md) | [UE 方案](../Docs/Architecture/Foundation-v0.2.md)单独定义群体状态、周期与触发。不能直接套用原来小怪只承受瞬时伤害的限制 |

## 对照时先看哪里

- Three.js 万剑归宗可以看第 122 帧的剑阵、207 帧的剑流、276 帧的冲击。组合演示的 Blender 时间轴已经串接两招，可看第 98 帧挥斩、108 帧冰晶、363 帧剑阵、448 帧齐发、517 帧命中。
- Unity 组合演示的前 4 秒与后 7 秒是展示节奏。首轮游戏先用 0.8 秒动作占用，单独设计收招、受击和视觉尾迹。直接等整段展示动画结束会破坏攒剑意和闪避的节奏。
- 旧角色由部件动画和形态键驱动。正式角色要另做可重定向骨架、挂点、移动混合与换装。Unity 的帧时间不能推算 UE、手机或怪海的性能。
- [旧 Unity 工作目录](../../AIAssetCreator/output/SwordArts/Unity/)继续保留后加的预览入口。源包是当时导出的快照。逐帧图、引擎缓存、播放器和本地环境不在本目录中。原 Three.js 目录保留在[霜落第二版](../../AIAssetCreator/output/FrostSword/v2/)和[万剑归宗](../../AIAssetCreator/output/FrostSword/Wanjian/)。

迁入的三个压缩包已逐一测试归档完整性，参考文件与迁移时的原件按字节比较过。引用的外部本机工作目录只用于追溯。若迁往其他电脑，项目内的文档、表格、录像、Blender 文件和压缩包仍可独立查看。
