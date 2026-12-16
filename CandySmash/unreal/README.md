# 糖果重击 · UE 5.9

在内容浏览器中打开 `/Game/Showcase/CandySmash/L_CandySmash`，按 **Alt + P** 进入 Play。无人物，关卡每 4.8 秒播放一次。双击同目录的 `LS_CandySmash` 可拖动时间轴。关卡停在编辑模式时，尚未激活的 Niagara 组件不显示粒子。

`NS_CandySmash` 可单独生成在技能落点，单次播放。默认使用单位缩放、零旋转，锤面朝 UE 的 +Y 方向，Z 向上。镜头震动由预览序列提供。时间和落点已预设，未接入角色、碰撞或伤害。部分特效用世界坐标计算顶点偏移，随角色旋转或缩放前需要另行适配。

| 秒 | 动作 | 调整位置 |
| --- | --- | --- |
| 0 至 1.68 | 抬锤、悬停、糖果和光带收拢 | Lollipop、Spirals、Treats、Glint |
| 1.68 至 2.10 | 向下加速，彩色拖尾贴合锤头 | M_Lollipop、M_Downstroke |
| 2.10 至 3.02 | 触地，冲击环、地裂、碎糖和星星扩散 | Flash、Shards、Cracks、Rubble、Confetti、Treats、Glint |
| 3.02 至 4.80 | 漩涡转动并淡出 | Vortex、Spirals、Treats、Halo |

`CandySmash_UE.mp4` 和 `Stages_UE.jpg` 来自 UE Movie Render Queue。视频共 288 帧，1800 × 1440，60 FPS，无声。Blender 文件提供可编辑网格、糖锤关键帧和主要特效的体积预览。粒子、糖面旋转、拖尾变形及最终着色在 Unreal 里计算。

左右对照视频 `ThreeJS_vs_UE.mp4` 左边为 Three.js 原版，右边为 UE 视频的居中正方形区域。两者对齐到 60 FPS，触地时间为第 126 帧（从 0 开始）。对照视频只用于验收。

## 运动数据

`motion.mjs` 调用上级目录的 Three.js 场景逻辑，按 60 Hz 采样实际三维几何与粒子属性。Blender 中隐藏了供 Niagara 使用的静态网格，可在大纲视图里显示。UE 播放独立于 Node、Blender 和视频文件。13 个 Niagara 发射器共用归一化年龄，材质通过世界位置偏移重建运动，锤头和漩涡使用解析动画。光晕和星芒始终朝向相机。轨迹按帧烘焙，修改整体动作需要重新采样。

`T_CandyMotion` 使用 RGBA16F，无 mip、最近邻采样。前 289 行按帧存放星芒、光晕、糖果、石块和碎屑。289、578、613 行分别是环绕、下砸、爆发网格顶点位置与透明度的起点。每行 2048 个像素，爆发每帧使用 6 行。编辑网格时需保留 UV0 的笔触坐标、UV1 至 UV2 的颜色与编号、UV3 至 UV4 的采样地址。

## 重建

工程已包含生成的二进制资产。以下仅用于重新生成，运行会覆盖同名资产、发射器和序列轨道。先备份手工调整，在编辑器中退出 Play 并关闭正在编辑的该序列和系统。

1. 在此目录运行 `node motion.mjs`，生成运动贴图与临时几何数据。需要上级 Three.js 工程的依赖。然后运行 `blender --background --factory-startup --python-exit-code 2 --python blender.py`。仅重建 Blender 文件可追加 `-- --blend-only`。
2. 通过 UE 5.9 编辑器工具集的 Python 环境运行以下步骤。分段执行时重新加载变量。首次构建用 `import_all`，更新已有网格时用 `b["import_mesh"]("Lollipop", replace=True)` 等逐个替换。更新已有贴图时运行 `b["motion_texture"](replace=True)`。

```python
import runpy
from pathlib import Path
root = Path("E:/MyUnrealProject/CandySmash/unreal")
b = runpy.run_path(str(root / "build.py"))
await b["import_all"]()
await b["materials"]()
await b["System"](call_tool).build()
await b["compile_saved"](call_tool)
runpy.run_path(str(root / "level.py"))["build"]()
```

仅修改材质时，重新载入 `build.py`，再用 `b["material"]("Flash")` 更新指定材质即可。使用 `render.py` 中的 `render(输出目录, 宽度, 高度)` 可在独立队列中重新渲染 PNG 序列。
