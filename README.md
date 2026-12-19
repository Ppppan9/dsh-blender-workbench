# Blender 建模工作台 · Blender Workbench

在 DeepSeek Harness 的会话里直接预览、编辑 Sculta 参数化模型：点选部件、**附到会话输入框**让 Agent 按你的要求修改源码，保存后画布自动刷新，并导出 GLB / `.blend` / STL / 3MF / OBJ / PNG。

A DeepSeek Harness plugin that puts a Blender-style modeling workbench inside the conversation: preview a Sculta parametric model, pick a part, attach it to the composer for the agent to modify, and export GLB / `.blend` / STL / 3MF / OBJ / PNG.

![Blender Workbench in the conversation](docs/preview.png)

## 安装

从仓库以本地 link 加入 DSH profile：

```bash
dsh plugin --profile <你的 profile> add "link:/绝对路径/dsh-blender-workbench"
```

安装后刷新页面；Host 端改动需要重新加载插件或重启应用。

## 两个入口

1. **会话顶部「建模」标签** — 在任意已开始的会话里打开完整工作台。标签由插件的 `conversation.view` 槽位注册（`建模` / `Model`）。
2. **左侧栏底部「3D 建模」** — 一键跳到当前会话的「建模」标签；如果当前在子会话里，会先回到主会话再打开。空白会话还没有标签条，底部入口会提示「先发送一条消息开启会话」。

> 标签条空间不足时，「建模」可能被折叠进标签行末尾的「更多会话视图」菜单（`…`）；侧栏底部入口同样能打开它。

## 工作流

1. **点选部件** — 在 3D 画布上点击，或在左侧「部件」列表里选择。画布会描边并高亮该部件，右侧「属性」标签显示材质、尺寸、体积、三角面、水密、连通分量和**部件源码**。
2. **附到会话** — 点「附到会话」。插件把该部件及其源码作为一张 **@blender** 引用卡片放进当前会话的输入框（不会自动发送消息）。在输入框补充你的修改要求，再发送给 Agent。
3. **Agent 修改** — Agent 看到的是模型路径、选中部件、部件源码和所有部件名。它直接编辑工作区里的 `model.sculta`。
4. **自动刷新** — 工作台约每 2 秒检查一次磁盘文件。Agent 保存后，画布会自动重新加载并提示「已从磁盘重新加载最新版本」。如果你正在源码编辑器里改东西，工作台不会打断你，而是显示一条横幅，让你选择**载入新版本**或**保留我的修改**。
5. **直接编辑源码** — 右侧「源码」标签可以手动改 `.sculta`，点「应用并保存」或按 `⌘S` / `Ctrl+S`。编辑期间画布保持上一版；应用时先编译校验，失败则显示错误条和行号，画布不动；通过后立刻更新画布，同时写回磁盘。保存失败时画布保留新版本并提示，不会假装成功。

![源码标签：编辑、校验、保存](docs/source.png)

## 导出

工具栏右侧「导出」菜单支持：

| 格式 | 说明 | 依赖 |
| --- | --- | --- |
| GLB | 通用 3D 场景格式，保留材质与部件 | 无（Host 内置 Sculta WASM 导出） |
| `.blend` | Blender 工程文件，继续精修 | `sculta` CLI |
| STL / 3MF / OBJ | 3D 打印与通用网格 | `sculta` CLI |
| PNG | 1400 px 等轴测棚拍预览图 | `sculta` CLI |

- 导出文件写到工作区的 `blender-workbench/out/` 下，统一命名为 `model.<格式>`。
- 导出针对**磁盘上的已保存版本**；有未应用的修改时会提示先应用并保存。
- 导出结果条可以「在访达显示」、对 `.blend` 点「在 Blender 打开」、对 PNG 点「查看预览图」（含大图灯箱）。检测不到 `sculta` CLI 时，除 GLB 外的格式会在菜单里标灰并说明原因；检测不到 Blender.app 时「在 Blender 打开」会禁用。

## 文件位置

模型位于当前会话工作区的 `blender-workbench/` 目录：

```
<workspace>/
  blender-workbench/
    model.sculta      # 模型源码（首次打开时由内置台灯示例播种）
    out/              # 导出产物
      model.glb / model.blend / model.stl / model.3mf / model.obj / model.png
```

模型文件是纯文本的 Sculta 源码，单位厘米，可以用任何编辑器修改，也可以直接让 Agent 编辑。

## 环境与限制

- 面向 macOS 桌面版 DeepSeek Harness（`client.js` 以宿主 React 运行；3D 预览使用 WebGL2 + 本机 GPU）。
- 编译与 GLB 导出由随插件分发、由 Host 提供的 Sculta WASM 完成，浏览器端实时预览同样走 WASM（首次加载约 1.7 MB）。
- 非 GLB 格式的导出与 PNG 渲染需要本机安装 `sculta` CLI（默认查找 `~/.local/bin/sculta`、`/opt/homebrew/bin/sculta`、`/usr/local/bin/sculta`，可用 `SCULTA_BIN` 覆盖）。
- 「在 Blender 打开」需要 `/Applications/Blender.app`（可用 `BLENDER_BIN` 覆盖）。
- v1 每个工作区只有一个模型 `model.sculta`；源码中的每个顶层命名部件都会成为可点选部件。
- 外部文件暂时写坏时：画布保留上一版；源码标签显示外部版本和错误，可直接修复；此时「附到会话」和导出被禁用，避免把坏文件或过期版本带进会话。
- 如果输入框当前不接受插入（例如正在生成中），「附到会话」会失败并提示稍后再试。
- 空白会话没有标签条，需要先发送一条消息开启会话。底部入口不会替你发消息。
- 插件只读写当前工作区内的 `blender-workbench/`，不访问网络；所有 API 都走 Host 同源路由。

## 开发

```bash
cd "dsh-blender-workbench"
npm install          # 安装 sculta-3d、three、esbuild
node build.mjs       # 打包 src/client.jsx → client.js，并做语法检查
```

- 插件由两部分组成：`index.js`（Host：同源 API、文件读写、WASM 分发、导出）和 `client.js`（由 `src/*` 打包的浏览器端：视图、侧栏入口、`@blender` 引用源）。
- Host 路由位于 `/blender-workbench/api/*`：`state`、`file`、`export`、`reveal`、`open-blender`、`wasm`、`export-file`。
- 安装到 DSH profile 后刷新页面即可加载；Host 端改动需要重新加载插件或重启应用。

## 许可

`GPL-3.0-or-later`。详见 [LICENSE](./LICENSE) 与 [NOTICE.md](./NOTICE.md)。

- Sculta（`sculta-3d` 与 `vendor/sculta.wasm`）：GPL-3.0-or-later，© wrong-nebula。
- three.js：MIT。
- esbuild（仅构建期）：MIT。
