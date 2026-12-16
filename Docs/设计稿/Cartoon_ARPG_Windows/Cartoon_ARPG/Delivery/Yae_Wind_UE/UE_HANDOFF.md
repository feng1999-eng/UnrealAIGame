# 八重神子施法演示交接

## 目标与参照

在已有 UE 项目独立测试目录中先还原 7 秒参考演出，之后再调实战时长。镜头采用明亮的日漫风正交斜俯视，另保留一个接近演出的侧面预览。角色、技能特效和游戏命中判定分别管理。

- **演出参考** 见 `ThreeJS/八重神子-螺旋手里剑.mp4`。同名 HTML 可暂停、慢放、隐藏特效与切换视角。单独人物与纯特效各有一个 HTML。
- **UE 导入起点** 为 `UE/Yae_Wind.fbx`，含人物、蒙皮、单根骨架、表情和一次完整施法。优先按新骨架导入，导入动画与 Morph Targets，保持 60 fps 采样，先核对 0 到 420 帧。无需将动作套到其他人形骨架。编辑源文件是 `UE/Yae_Wind.blend`，贴图随附在 `UE/Textures/`，请保留相对目录。
- **原件** 保存在 `Model/`，包含原始 PMX、tex、sph、BMP 和原说明。原文件未改动。原始 456 根骨骼在 FBX 中都有对应项，另加统一根骨 root 和特效定位骨 FX_Wind。名称映射见 `UE/Bones.csv`。FBX 用于复现当前演示，辅助骨以统一局部轴烘焙，未移植原版 MMD 关节物理。原模型有 66 个表情形变，演出使用 Mouth_A、Smile、Focus、Blink。
- **材质** 使用 Face、Hair、Body、Skin 四张 PNG。先检查贴图、法线与背面，按需使用双面和透明遮罩，参考 alpha 阈值 0.4。FBX 合并了相同贴图的材质，去除预览中关闭的头发叠层、星目、重复裙侧背面与重复三角形。原始 PMX 保留全部材质。Web 端卡通光照在 `ThreeJS/yae-local/model.js`，描边由 Three.js OutlineEffect 绘制。UE 里需重新实现明亮的分段着色、面部弱阴影和细描边。
- **尺寸** 为便于移植，假设原姿势从地面到头饰顶端约 175 cm。演示角色在原点，前方为 Three.js 的 +Z。Blender 坐标是 (x,−z,y) 乘每单位厘米数。检查 UE 中实际朝向和尺寸，若角色不朝 +X，应将角色与轨迹一起转到统一朝向。

## 动作与风刃同步

使用同一个播放时钟驱动动画、特效和 `UE/Wind.wav`，音效从 0 秒开始。时间以秒为准，帧编号从 0 起算。

| 时间 | 动作 | 核对点 |
|---|---|---|
| 0.00 | 起势 | 从右手附近聚集 |
| 1.25 | 成形 | 风刃中心悬在掌心上方 |
| 2.78 | 引臂 | 下沉重心、转腰、手与风刃一起移动 |
| 3.50 | 出手 | 第 210 帧，切换到独立飞行 |
| 4.47 | 爆发 | 268.2 帧，按时间触发，不提前取整 |
| 5.60 | 收势 | 余波消散，角色回位 |
| 7.00 | 结束 | 清理特效，恢复待机或重播 |

1. **先对齐演出**。将单个面向镜头的 Niagara Sprite 或平面中心放在骨骼 `FX_Wind` 的位置，它的轨迹已覆盖从抬手到飞行再到爆发的全过程。仅取位置，朝向跟随相机。此模式不需要再加飞行位移或手掌偏移。若导入器移除了辅助骨，可改读 `UE/WindPath.csv`，在相邻行间插值。
2. **透明图集** 为 `UE/Wind_16x16.png`，4096×4096 RGBA，16 列 16 行，每格 256 像素，左上起逐行。使用 30 fps，帧号为 min(209, floor(t × 30))，仅前 210 格有效，其余 46 格留空。7 秒时隐藏。材质使用颜色及 Alpha，检查透明度和格边渗色。宽高均取 WidthCm。图集含定点风刃、拖尾和爆发，不含人物、场景与中心位移。当前拖尾按参考镜头向左，任意方向玩法需另做顺着速度的拖尾。
3. **切换为游戏逻辑时**，蓄力阶段从 FX_Wind 取位置，在出手瞬间保存世界变换，生成独立投射物并沿目标方向飞行，之后不再跟随角色。将命中逻辑独立处理。演示固定在 4.47 秒爆发，未包含敌人、碰撞、扣血、取消窗口或实战冷却。演示原始曲线从出手点线性插值到 (0,9,31)，叠加高度 1.4 × sin(πu)，u 为归一化飞行进度。具体看 motion.js 末尾。
4. **分阶段验证**。在 1.25、3.50、4.47、5.60 秒对照交互预览。检查足底接触、肩袖穿插、出手连续性和俯视可读性。衣袖、裙摆和头发已有简化骨骼摆动，暂时避免叠加第二层模拟。先验收动作，再调材质和 Niagara。

## 数据与源代码

- `UE/WindPath.csv` 有 421 行数据，TimeSec 为时间。FX_X/Y/Z 为风刃中心，Hand_X/Y/Z 为右手腕，单位 cm。约定 UE 角色局部 +X 向前、+Y 向右、+Z 向上。Three.js (x,y,z) 转表中 (z,−x,y) × 7.74977827706498。WidthCm 为正方形图集显示边长。若使用定位骨，表内位置仅用于校验。
- `UE/Cast60.json` 为 Three.js 的原始坐标及采样数据。bones 记录原骨骼索引、名字、FBX 名称、父级、静止局部和世界位置。每帧 transforms 依 animatedBoneIndices 排列，每项是相对静止的局部位移 dx,dy,dz 和局部四元数 qx,qy,qz,qw。face 依 faceIndices 排列。hand、fx 是原始 Three.js 空间的位置。该 JSON 用于重建或比对，勿直接当成 UE 局部变换。
- `ThreeJS/yae-local/cast/motion.js` 负责人物关键姿势、腿部求解、袖摆、表情、右手挂点与飞行。`main.js` 负责时间轴、相机、缩放和音效。`scenery.js` 是预览布景，远景为绘制的背景，未包含可直接导入的 3D 地图。
- `ThreeJS/wind-fx/effect.js` 控制风线、成形、旋转、拖尾、爆发，`effects.glsl` 是核心着色器，可作为 Niagara 和材质的参考。纯特效网页中的横移属于独立演示，不要再叠加到人物版。
- 目前仅验证过本地网页与 Blender 的 FBX 回读。Windows / Unreal 的导入、材质、骨骼压缩、实际运行和性能仍待实机验收。

## 可选的重新构建

直接打开 HTML 或导入 FBX 无需安装 Node.js。需要改源码时，在 Windows 安装 Node.js 与 npm 后运行根目录 Rebuild_ThreeJS.cmd。首次构建须能访问 npm。子目录保留不同 Three.js 依赖版本，使用各自的锁文件。脚本会重新生成三个网页。需要重新录制时，安装 Chrome 和 FFmpeg 并将 ffmpeg 加入 PATH。

在包根目录运行下面的可选命令。Blender 命令可换成本机可执行文件的完整路径。烘焙会覆盖同名派生文件，请保留自己的修改。

```bat
node ThreeJS/yae-local/cast/render.cjs
node ThreeJS/wind-fx/export.cjs
node Tools/sample.cjs
blender -b --factory-startup --python-exit-code 1 --python Tools/bake.py
blender -b --factory-startup --python-exit-code 1 --python Tools/verify_fbx.py
```

sample.cjs 会生成临时网格 Tools/Mesh.temp.json 和 UE 下的采样数据。bake.py 使用 Blender 5.3.1 验证过。单独的高码率透明 MOV 可经 export.cjs 生成，包内用透明图集代替。重新生成图集使用以下命令。

```bat
ffmpeg -y -i "ThreeJS/风刃-定点透明.mov" -vf "select='not(mod(n,2))',scale=256:256:flags=lanczos,format=rgba,tile=16x16:nb_frames=210:color=black@0" -frames:v 1 -update 1 UE/Wind_16x16.png
```
