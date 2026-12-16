# 琳奈地铁试玩

用 UE 5.9 打开 `我的项目.uproject`，在内容浏览器进入 `Content/Runtime/Maps`，打开 `L_LynaePlay`，按 **Alt + P** 试玩。WASD 移动，Shift 切换移动速度，空格跳跃。鼠标左右键分别触发三段和四段连击，F、Q 触发另外两组动作，R 播放糖果重击。

**E** 释放风遁·螺旋手里剑。按下时记录琳奈的位置和朝向，蓄力后向前飞行，在约 8.8 米处展开风暴。起手占用 1.15 秒动作时间，整段约 3.8 秒，播放结束后可再次释放。目前只播放动作和特效，未做碰撞判定或伤害。

运行时资源在 `Runtime/VFX/WindVortex`。每个试玩关卡只放一个 `BP_WindCast`，由 `BP_Lynae` 的 E 键事件调用。事件源码见 [wind_input.dsl](Tools/Rendering/wind_input.dsl)。在 UE Python 中用 `runpy.run_path` 加载 [wind_skill.py](Tools/Rendering/wind_skill.py)，首次复制素材用 `runtime_assets()`，在地铁关卡退出 Play 后用 `build()` 重建时间轴和场景绑定。后者会保存当前关卡。

## Windows 地铁画质与试玩

在工程目录的 PowerShell 中运行 `.\Tools\Rendering\PlayMetro.ps1`，直接打开地铁试玩窗口。默认输出 1600×900，内部按 70% 分辨率渲染后用 TSR 重建，帧率上限 60。加 `-ScreenPercentage 100` 可按窗口原始分辨率渲染。若引擎安装在自定义位置，可用 `-EditorPath` 指定 `UnrealEditor.exe`。

`Config/Windows/WindowsEngine.ini` 为整个 Windows 工程启用 DX12、SM6、Lumen 软件追踪、Nanite 和虚拟阴影贴图。已运行的旧编辑器需要保存工作并重启才能切换到 SM6。脚本里的分辨率和画质参数只作用于新开的试玩窗口。

地铁的 14 个可见分区在 `Runtime/Environments/Metro/Meshes/Platform`，与 `SM_PlayTrain` 一起使用 Nanite。隐藏的 `SM_PlayStation` 继续负责原场景碰撞。地铁材质在 `Materials/Lumen`，琳奈使用 `Runtime/Characters/Lynae/Materials/Metro` 下的 45 个材质实例。关卡中的 `Metro | Lynae portrait` 是检查人物和雾切材质的近景相机。站台下方的 `Metro | Candy materials` 在开局预热一次特效，减少首次按 R 时的灰色占位材质。

需要从源文件重建地铁、灯光、人物和雾切材质时，打开 `L_LynaePlay`，退出 Play，在 UE Python 控制台执行以下代码。脚本会直接保存生成的资源。检查场景后再保存当前关卡。糖果特效材质由游戏与展示关卡共用，着色代码单独维护在 [shaders.py](../CandySmash/unreal/shaders.py)。

```python
import runpy, unreal
from pathlib import Path
project = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
runpy.run_path(str(project / "Tools/Rendering/metro_lighting.py"))["rebuild"]()
```

## 文件放在哪里

UE 的 `/Game` 对应磁盘上的 `Content`。先按用途选目录，再按角色、场景或功能分组。

| 目录 | 用途 | 示例 |
| --- | --- | --- |
| `SourceAssets/Characters` | 角色导入源文件和着色器源代码 | `Lynae/SK_Lynae.fbx`、贴图、HLSL |
| `SourceAssets/Environments` | 场景模型和原始贴图 | `Metro/SM_Station.fbx`、`Metro/SM_Train.fbx` |
| `SourceAssets/Items` | 手持道具原稿、导入文件和着色代码 | `MistsplitterReforged` 的 Blender 文件、FBX、两张星纹贴图和 HLSL |
| `SourceAssets/Animations` | 原始动作包，按来源分组 | `Quaternius/UAL2_Standard.glb` |
| `Tools/Animation` | UE 导入脚本与离线动作转换脚本 | `import_ual.py`、`retarget_ual.py` |
| `Content/Runtime` | 试玩关卡使用的游戏资源 | 角色、场景、道具、战斗逻辑和特效 |
| `Content/Showcase` | 独立展示和效果对比 | 地铁材质对比、糖果舞台、风特效 |
| `Content/Library` | 重新生成游戏资源时使用的 UE 底稿 | `Characters/Lynae/Movement` 的六个基础动作 |
| `Content/Archive` | 已替换的 UE 资源 | `Characters/Lynae/Animations` 的旧版动作 |
| `SourceAssets/Archive`、`Tools/Archive` | 旧流程的源数据与脚本 | `KinemIQ` |

## 游戏资源与依赖

- `Runtime/Maps` 放正式试玩关卡。`Runtime/Environments/Metro` 放关卡中的地铁网格、贴图和材质。
- `Runtime/Characters/Lynae` 放角色蓝图、骨骼网格、材质、贴图和动画。新增角色时在 `Characters` 下建同级目录，分别保存该角色的骨架和重定向结果。
- `Runtime/Combat/BPC_Combo` 管理连击衔接和动作播放。`BP_Lynae` 处理输入和 R 键特效，`ABP_Lynae` 负责动画表现。当前使用自定义蓝图逻辑，尚未接入 Gameplay Ability System（GAS）。
- `Runtime/Items/MistsplitterReforged` 放琳奈当前手持道具。更换时同步检查 `BP_Lynae` 的 `PropModel` 默认值和 `Prism` 组件的静态网格。旧道具保留在 `Archive/Items/PrismArc`。
- `Runtime/VFX/CandySmash` 放游戏和展示关卡共用的 Niagara 系统、材质与网格。仅供展示的镜头、舞台和序列放在 `Showcase`。
- 展示关卡可以引用 `Runtime`。游戏资源不引用 `Showcase`、`Library` 和 `Archive`。目录划分本身不控制打包范围，发布前还需核对打包地图和 Cook 设置。
- `Characters/Mannequins`、`ThirdPerson`、`Input` 等模板资源沿用 UE 原路径。已有胡桃资源保留在 `Content/Characters/HuTao` 和 `SourceAssets/HuTao`。

## 展示关卡

| 用途 | UE 资源路径 |
| --- | --- |
| 地铁材质对比 | `/Game/Showcase/Metro/L_LynaeMetro`、`/Game/Showcase/Metro/L_LynaeJonn` |
| 糖果重击 | `/Game/Showcase/CandySmash/L_CandySmash` |
| 风特效与 Niagara 版本 | `/Game/Showcase/WindVortex/L_WindVortex`、`/Game/Showcase/WindVortex/Niagara/L_WindNiagara` |

特效制作工程与 UE 工程并列，保留原始 FBX、生成脚本及渲染参考。重建步骤见 [CandySmash](../CandySmash/unreal/README.md) 和 [WindVortex](../WindVortex/unreal/README.md)。

## 维护与重建

在 UE 内容浏览器中移动或重命名 UE 资产，并修复重定向器。移动外部源文件时同时更新导入来源、脚本和文档。用引用查看器核对关卡依赖，打开关卡并进入 Play 验证。

### 手持道具

从工程目录执行以下命令，用 Blender 5.3 重新导出 FBX 和两张内嵌贴图。脚本会覆盖同目录下的导出文件，原始 `.blend` 保持不变。

```powershell
blender --background --factory-startup --disable-autoexec SourceAssets/Items/MistsplitterReforged/Mistsplitter_Reforged.blend --python-exit-code 3 --python Tools/Items/export_mistsplitter.py
```

在 UE 中重新导入时保留两套 UV，关闭自动生成光照贴图 UV。第 0 通道区分五种表面，第 1 通道保存发光渐变。`Mistsplitter.hlsl` 对应 `M_MistsplitterReforged` 的 Custom 节点，修改着色代码后需同步到该节点并应用材质。

### 角色动作

重建琳奈动作会写入 `Animations/Combat` 的九个动作，并更新 `Animations/Movement` 的六个移动动作的握持姿态。保留 `Animations/A_Platform` 参考动画和 `Library` 中的底稿。直接重新导入 FBX 会丢失脚本叠加的动作数据。

需要重建时，先退出 Play 并备份已有改动。在 UE Python 控制台中执行以下代码，把最后一行的路径换成本机已安装 NumPy 的 Python 解释器路径。

```python
import runpy, unreal
from pathlib import Path
project = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
tools = runpy.run_path(str(project / "Tools/Animation/import_ual.py"))
tools["rebuild_ual"](r"C:\path\to\python.exe")
```

换用不同骨架时，先核对骨名、参考姿势和比例。当前转换脚本按琳奈的 MMD 骨骼映射，换模型后需要重新验证。
