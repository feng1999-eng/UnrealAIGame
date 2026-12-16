# UnrealAIGame

## 在另一台电脑打开试玩工程

安装 Git、Git LFS 和与项目匹配的 **Unreal Engine 5.9**。如果该电脑上的 UE 5.9 使用不同的安装标识，在打开项目时选择对应的本地引擎。

```powershell
git lfs install
git clone https://github.com/feng1999-eng/UnrealAIGame.git
cd UnrealAIGame
git lfs pull
```

打开 `ThirdPersonGame/ThirdPersonGame.uproject`，按提示编译 C++ 模块。在内容浏览器双击关卡，再按 **Alt + P** 试玩。

| 试玩关卡 | 内容浏览器路径 | 玩法 |
| --- | --- | --- |
| 琳奈地铁 | `Content/Runtime/Maps/L_LynaePlay` | 鼠标左右键连击，**E** 施放风遁，**R** 播放糖果重击。见[琳奈操作说明](ThirdPersonGame/README.md)。 |
| 神社湖 | `Content/YaeWind/L_ShrineLake`（默认打开） | **R** 施放螺旋手里剑并破坏场景道具。见[神社湖操作说明](ThirdPersonGame/Preview/YaeWind/操作说明.md)。 |

## 编辑网页版特效

`CandySmash`、`Chidori` 和 `WindVortex` 各自是一个 Node.js 项目。进入对应目录运行 `npm ci` 安装依赖，再运行 `npm start` 启动预览或 `npm run build` 构建离线 HTML。UE 与 Blender 的重建方式见 [CandySmash](CandySmash/unreal/README.md) 和 [WindVortex](WindVortex/unreal/README.md)。

## 设计稿与素材库

- [卡通 ARPG 设计稿](Docs/设计稿/Cartoon_ARPG_Windows/Cartoon_ARPG/README.md)包含策划、数值表、预览和参考项目。
- [Yae Wind 素材库](Docs/素材库/Yae_Wind_UE/UE_HANDOFF.md)包含人物模型、特效、音频、预览和 UE 交接资料。

## 多人开发

从最新的 `main` 建立工作分支，提交后推送到 GitHub，再开 Pull Request 合并。修改同一个 UE 蓝图、关卡或其他二进制资产前，和队友约好由谁编辑。Git 无法像合并源码一样合并这些资源。

在多台电脑之间切换时，先在原电脑提交并推送工作分支，再在另一台电脑检出该分支并拉取更新。Git LFS 会随克隆和拉取下载版本对应的二进制资产。
