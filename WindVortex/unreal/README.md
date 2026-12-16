# 风遁 · 螺旋手里剑

在 UE 5.9 的内容浏览器打开 `/Game/Showcase/WindVortex/L_WindVortex`，按 **Alt + P** 进入游戏。默认镜头自动跟拍，12 秒循环一次。双击 `LS_WindCast` 可以在 Sequencer 中逐帧查看。停止播放后，编辑器默认显示蓄力成形的状态。

| 时间 | 动作 |
| --- | --- |
| 0 至 2.16 秒 | 掌心聚能，四片风刃展开 |
| 2.16 至 4.18 秒 | 维持旋转，镜头转到侧面 |
| 4.18 至 5.48 秒 | 侧身蓄力，挥臂出手 |
| 5.48 至 6.94 秒 | 飞行跟拍，拖尾追赶弹体 |
| 6.94 至 10.23 秒 | 命中石柱，风暴球扩张，碎石、风环和尘雾散开 |
| 10.23 至 12 秒 | 镜头切回施术者，收势复位 |

## Niagara 版

打开 `/Game/Showcase/WindVortex/Niagara/L_WindNiagara`，按 **Alt + P** 循环播放。也可以直接看 `WindNiagara.mp4`，这是 UE Movie Render Queue 渲染的 1920 × 1152、60 FPS 无声预览。为避免开头闪现编辑器的默认持球姿势，视频首帧沿用第一个有效动画帧。

新版使用独立序列 `LS_WindNiagara`。在 Sequencer 里展开三个 `WV_NS_` 开头的轨道，可以看见 Niagara 组件的生命周期。按顺序播放能看到完整拖尾，直接跳帧无法恢复之前的全部移动路径。角色、四片风刃、地形、冲击环和部分光线仍沿用原版网格与材质。两个关卡共享这些资产。

| 系统 | 发射器数 | 作用 |
| --- | --- | --- |
| `NS_Infusion` | 4 | 三条局部空间螺旋风带和向掌心汇聚的光屑 |
| `NS_Slipstream` | 7 | 五条世界空间 Ribbon 记录出手后的实际轨迹，叠加尾雾与速度线 |
| `NS_Tempest` | 7 | 网格粒子膨胀成风暴球，依次释放放射光、碎石、余光、尘浪、切向风纹和最后一波风屑 |

这三个系统使用 CPU 模拟。粒子位置、速度和尺寸在 Niagara 的粒子更新模块中计算，外观由 `Niagara/Materials` 下的 11 个材质控制。投掷和命中时间由 Sequencer 编排。新版关卡已用 Niagara 替换原版的 `Trail`、`Burst` 和 `Ejecta` 三个静态网格体。

## 文件

- `WindCast.mp4` 是 UE Movie Render Queue 导出的无声预览，1600 × 960，30 FPS。
- `WindVortex.blend` 包含原创人物、投掷骨骼、相机、风刃和地形。Blender 中可预览动作和特效体积。光丝、烟雾、碎石和发光的最终外观由 UE 材质计算。
- `FBX` 是 19 个静态网格的导入源。角色的第四个 UV 通道保存部位编号，UE 用材质顶点偏移重现投掷动作。请保留网格的 UV 通道。
- `MPC_Cast.CastTime` 由 Sequencer 驱动。独立预览时默认值为 -1，材质维持手持状态。镜头和飞行是预设轨迹，命中点在 UE 世界坐标 `(-1800, 0, 152)` 厘米。本关卡不包含瞄准、碰撞判定或伤害逻辑。

## 重建

关卡与材质已经保存。以下步骤仅供修改源文件后重新生成，执行会更新同名资产并重建该序列的所有轨道，先备份手调过的资产。

1. 在 `WindVortex` 目录安装锁定的 Node 依赖后运行 `node unreal/scene.mjs`，把 Three.js 的网格写入本机临时目录。
2. 在同一目录执行 `blender --background --factory-startup --python-exit-code 2 --python unreal/blender.py`。生成脚本使用 Blender 4.5.3 LTS，源文件已用 Blender 5.3.1 验证可读。
3. 在 UE 编辑器退出 Play，保存其他工作，关闭正在编辑的该序列。在支持顶层 await 的 UE Python 执行环境运行以下脚本。路径按本地目录调整。

```python
import asyncio
import runpy
from pathlib import Path

root = Path("E:/MyUnrealProject/WindVortex/unreal")
seq = runpy.run_path(str(root / "sequence.py"))
stage = seq["stage"]
seq["clock"]()
for path in sorted((root / "FBX").glob("SM_*.fbx")):
    stage["import_mesh"](path.stem[3:], replace=True)
    await asyncio.sleep(0)
for name in stage["layers"]["LAYERS"]:
    stage["material"](name)
    await asyncio.sleep(0)
await stage["assemble"]()
await seq["author"]()
```

`motion.py` 定义投掷动作、轨迹和跟拍。调整时同步检查 `materials.py` 的时间、肢体角度和 `impact.py` 的尾迹。三个文件共用米制坐标，X 向画面右侧，Y 向上，Z 指向落点。

### 单独重建 Niagara 版

保留原版的网格、材质和 `MPC_Cast`。退出 Play，保存关卡并关闭正在编辑的序列和粒子系统。以下命令需要 UE 5.9 的编辑器工具集 Python 环境提供 `call_tool` 和顶层 `await`，会重写新版同名材质、发射器和序列轨道。

```python
import runpy

fx = runpy.run_path("E:/MyUnrealProject/WindVortex/unreal/niagara.py")
await fx["build"](call_tool)
```

`niagara_fx.py` 定义发射速率、粒子运动和材质着色。`niagara.py` 负责生成资产、重编译、关卡和序列绑定。单独修改发射器后，用 `await fx["System"](call_tool, "Tempest").build()` 重建对应系统，再用 `await fx["compile_saved"](call_tool, ["Tempest"])` 刷新已保存的模拟脚本。重编译只重新加载指定的系统，结束后恢复编辑器原来的加载编译选项。
