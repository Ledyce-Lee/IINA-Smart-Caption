# Smart Caption for IINA

当前版本为 **1.8.7.5**，面向 IINA 1.5.x。这个版本调整了 Chat 推理显示和图片保存弹窗，详见[更新记录](CHANGELOG.md)。

一个本地 IINA 插件：读取当前启用的文字字幕，将字幕文本发送到 OpenRouter、SiliconFlow 或 OpenAI 兼容服务，用于问答、带时间范围总结，并将回答中的字幕引文变成可点击的跳转链接。回答会流式显示并实时计时，支持 Markdown、复制、追问和编辑后重新发送。

## 安装

1. 下载 [1.8.7.5 安装包](dist/Smart-Caption-for-IINA-1.8.7.5.iinaplgz)，用 IINA 打开 `.iinaplgz`。升级时选择替换已有版本，安装后重启 IINA。可用随附的 [SHA-256 文件](dist/Smart-Caption-for-IINA-1.8.7.5.sha256)校验下载。
2. 进入 IINA 的「设置 → 插件 → Smart Caption for IINA → Preferences」，为所选服务填写 API Key 和模型。接口地址留空时使用服务商默认值，也可以填入兼容接口。
3. 打开视频，在「插件」菜单选择「打开 Smart Caption for IINA」，或按 `Ctrl+Shift+A`。如果没有可用字幕，可点击「生成字幕」并选择已配置的识别方式。识别完成后会在视频同目录生成 `视频名.smart-caption.srt` 并自动载入。

也可以在 IINA 的插件设置中输入 [GitHub 仓库地址](https://github.com/Ledyce-Lee/IINA-Smart-Caption)进行安装。IINA 会安装仓库当时公开的版本。要安装指定的 1.8.7.5，请使用上面的安装包。

已有字幕问答只需配置模型服务。对话扩展使用 macOS 的 `/usr/bin/python3`，Film 截图去重需要 Swift 工具链，媒体合并需要 FFmpeg 和 ffprobe。语音识别按所选方式配置 VideoCaptioner、Apple SpeechAnalyzer 或 ASR 接口。

## Chat 与 Note

顶部可在 Chat 与 Note 间切换。Chat 中保存的总结会写为 `视频名.summary.md`，普通问答会写为 `视频名.chat.md`。Note 会列出当前视频同一文件夹内、文件名含视频名的全部 Markdown 文件，并可新建 `视频名.summary.md`、`视频名.note.md` 或 `视频名.moment.md`。

在 Chat 中可拖入图片文件，或在输入框按 `⌘V` 粘贴图片。图片依次追加到输入框上方。拖动缩略图可以重排，模型按左下角的编号接收图片。用插件截取的当前画面以及从当前视频 Gallery 选中的截图会附带播放时间。

Note 阅读状态会保留时间链接的跳转能力；点击“修改”后可使用系统的复制、粘贴、撤销、重做快捷键编辑 Markdown，并同步显示预览。Moment 新建时会立即为当前时间点截图；编辑时点击 Capture 也会在光标位置插入截图和可跳转的时间链接。截图统一保存到对应笔记目录下的 `视频名-图片` 文件夹，不会堆积在视频或笔记根目录。关闭未保存的标签页会显示“保存更改？”确认框。

阅读状态可将当前 Markdown 放入废纸篓；编辑状态下操作区切换为“保存”和“取消”。取消未修改内容会直接退出，取消已有修改会询问是否保存。每个标签页会独立记住编辑状态，来回切换不会退出正在编辑的文件。编辑区与 Markdown 预览区之间的分隔线可左右拖动。文件选择框始终显示选择提示；标签页对长文件名进行中间省略，只保留`.note`、`.summary`等类型后缀，不显示末尾的`.md`。

设置页的“Note 文件位置”可控制读取范围：视频所在文件夹始终启用，视频默认附件文件夹默认启用，其他路径支持按相对视频位置或绝对路径添加。新建 Markdown 与附件保存位置只能从当前读取范围中选择；若路径被取消或删除，保存位置会自动回到视频所在文件夹。

## 外观与模型

模型行右侧的上、下按钮可调整模型显示顺序。配色中的色块与十六进制值会同步更新；点击“保存当前主题”后可为整套配色命名并确认保存，已保存主题可从下拉框应用或删除。主题同时写入主偏好、独立备份偏好和插件数据目录，插件升级后会自动恢复。

## 双语字幕

加载可读取字幕后，点击“生成翻译”。可选择谷歌翻译、DeepL 或已有的 OpenAI 兼容模型，并生成独立字幕或双语字幕。生成文件会保存到视频同目录并自动载入。

## 字幕兼容与取消

问答和总结支持 SRT、VTT、ASS/SSA、MicroDVD SUB、SubViewer、SAMI、TTML 与 LRC 等常见文字字幕格式。VTT 中的样式、逐词时间标签和网页实体会在发送前清理，连续短片段会合为保留时间范围的语义段，避免模型长时间只返回推理内容。模型生成期间，可在回答气泡右下角点击“取消”立即结束本次等待并恢复提问。

## 使用边界

字幕问答会将所选字幕文本和问题发送至你配置的模型服务；附图问答会发送主动选择的图片。云端语音识别会发送待识别音频片段，本地识别的处理方式取决于所选工具。图片字幕、没有文字层的内嵌字幕可能无法读取；此时请加载外置文字字幕或生成字幕。请按功能选择可信任的服务和所需凭据。

模型回答以 Markdown 显示。对话扩展可按需展示接口返回的推理文本和工具调用信息。插件要求模型将每项视频结论标为 `([mm:ss]-[mm:ss])` 或 `([hh:mm:ss]-[hh:mm:ss])`，并把该时间范围渲染为跳转链接。超长字幕会按设置的字符上限截取：问答优先传递与问题相关的字幕片段，总结则均匀覆盖全片。API URL 留空时使用各服务商的官方 Chat Completions URL。

## 图片与对话扩展

用 IINA 打开本地照片，进入 Chat，点击图片按钮 → 用当前图片提问。也可直接发送文字。图片选择、拖入和粘贴可接收 HEIC、HEIF、AVIF 等格式，根据实际文件内容解码。常见模型使用 JPEG 或 PNG；可直传的格式随模型接口选择。动图在需要兼容转换时发送静帧。超过12 MB的发送副本会缩放，拖入上限64 MB，更大的文件可通过“浏览”打开。Image I/O 解码 HEIF/AVIF 失败时可使用 ASR 设置中的 FFmpeg，或 Homebrew 安装路径。格式转换产生的文件在请求准备后清理。

保存对话并选择插入图片时，当前照片、从原生浏览面板选择的原图直接写入相对链接。移动照片时请同步更新笔记链接。剪贴板和网页视图中拖入的文件只有图像数据，会按需写为附件。视频截图继续使用原有保存规则。

在插件设置中，前往「截图」和「字幕上下文」之间的「对话扩展」保存配置，在 Chat 输入框旁点击滑杆图标，选择本次会话需要的功能。引用字幕可选不引用、跟随视频或浏览外部字幕。对话会自动附带当前媒体的文件名。新会话、刷新对话或切换媒体会重置联网搜索、字幕引用、MCP 和 Skill 的选择。所有扩展关闭时不启动扩展进程或连接工具服务。扩展运行使用 macOS 可用的 /usr/bin/python3（如系统提示，请安装 Apple Command Line Tools）。

在「引用字幕」下方，可以选择「不显示」「仅显示 CoT」或「全部显示」。初次打开窗口时默认为「不显示」。选择应用于后续的提问和总结，启用 CoT 显示时，新回答的推理内容默认展开。可用模型状态旁的按钮分别展开或收起推理与工具调用。显示选项不改变本轮启用的工具，复制与保存仍只包含回答正文。「模型推理」另设「自动」「强制开启」「关闭」，具体可用项由当前服务与模型决定。

- 联网搜索可选 OpenRouter 原生搜索，或独立 Tavily 兼容服务。独立搜索需要配置密钥，并单独填写要发送给搜索服务的查询词。查询结果的标题、链接和短摘录会提供给当前模型；原生搜索可产生服务商费用。
- 兼容 OpenAI、Anthropic、Gemini 的工具通过各自的消息协议往返。oMLX 始终保留 tool_choice=none，通过文本 JSON 指令调用本轮选中的工具，避免与服务端 MCP 混用。效果取决于模型遵循指令的能力。工具模式按轮请求，工具运行完后一次显示最终回答。
- MCP 设置接受标准 mcpServers JSON 对象或配置文件的绝对路径。远程服务填写 url、可选 headers，本地服务填写 command、args 和可选 env，推荐绝对可执行文件路径。打开服务目录时查询工具，实际发送时只暴露勾选项。每轮独立建立 MCP 会话，支持 stdio 和 Streamable HTTP。服务需提供 tools/list 和 tools/call；认证使用静态请求头。服务可选的 imageArgument 指定接收图片的参数名。模型用1开始的附件编号填写该字段，插件只为本轮已选服务将编号替换成对应图像的 data URL。勾选这类工具即允许它接收相应附图。
- Skill 每行一个目录，可指向含 SKILL.md 的目录或其父目录。按需读取选中的指令和其中链接的 references 下的 Markdown／文本资料。不会运行 Skill 脚本。指令和搜索上下文合计最多10000字符，工具返回合计最多8000字符，每次回答最多5轮模型请求、8次工具调用。

## 仓库结构

| 路径 | 用途 |
| --- | --- |
| `Info.json`、`main.js` | IINA 在仓库根目录读取的插件清单和入口 |
| `window.html`、`preferences.html` 和其他 JS、CSS 文件 | 插件主窗口、设置页和功能模块 |
| `chat-extensions.py`、两个 Swift 文件 | 对话扩展、Apple 语音识别和 Film 图片指纹助手 |
| `dist/` | 1.8.7.5 原始安装包及 SHA-256 校验文件 |
| `CHANGELOG.md` | 版本更新记录 |

IINA 直接加载这些源码文件。打包时，在仓库根目录运行下面的命令，从已提交的源码生成安装包。路径中的 IINA 应用位置可按实际安装位置调整。参见 [IINA 插件打包说明](https://docs.iina.io/pages/creating-plugins.html#packing-a-plugin)。

```sh
build_dir=$(mktemp -d)
mkdir "$build_dir/Smart-Caption-for-IINA"
git archive HEAD -- . ':!.gitignore' ':!dist' |
  tar -x -C "$build_dir/Smart-Caption-for-IINA"
(
  cd "$build_dir" &&
    /Applications/IINA.app/Contents/MacOS/iina-plugin pack Smart-Caption-for-IINA
)
```

## 上传到 GitHub

- **GitHub Desktop**。通过 **File → Add Local Repository** 添加本目录，然后点击 **Push origin**。终端也可以在本目录运行 `git push origin main`。[GitHub Desktop 添加本地仓库](https://docs.github.com/en/desktop/adding-and-cloning-repositories/adding-a-repository-from-your-local-computer-to-github-desktop)
- **GitHub 网页**。在仓库的 **Add file → Upload files** 上传根目录内的文件和 `dist/`，并用 `⌘⇧.` 在 Finder 中显示 `.gitignore`。上传时跳过 `.git/` 和 Finder 可能生成的 `.DS_Store`。如果目标仓库仍有旧版的 `save-panel` 和 `save-panel.m`，需要在网页上另外删除这两个已退役文件。[GitHub 网页上传说明](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository)
- **Release**。源码上传后，可以在 **Releases → Draft a new release** 选取标签 `v1.8.7.5`，将 `dist/` 中的安装包和校验文件添加为附件。[GitHub Release 发布说明](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)
