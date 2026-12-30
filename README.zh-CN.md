# Smart Caption for IINA

[English](README.md) · **简体中文**　|　[下载 2.1.7](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases/download/v2.1.7/Smart-Caption-for-IINA-2.1.7.iinaplgz) · [更新记录](CHANGELOG.md)

Smart Caption 是为 macOS 播放器 IINA 1.5.x 开发的视频助手插件，可生成、翻译和优化字幕，支持字幕检索、章节导航和片段导出。你可以围绕字幕、画面和视频片段与 AI 对话，也可以调用本机的 Codex、Claude Code 或 OpenCode 分析视频内容，生成带时间链接的总结、课程讲义和图文笔记。

## 安装

1. 下载 [2.1.7 安装包](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases/download/v2.1.7/Smart-Caption-for-IINA-2.1.7.iinaplgz)，用 IINA 打开 `.iinaplgz`。升级时选择替换已有版本，安装后重启 IINA。可用随附的 [SHA-256 文件](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases/download/v2.1.7/Smart-Caption-for-IINA-2.1.7.sha256)校验下载。
2. 打开一个本地视频，按 `Ctrl+Shift+A`，或从「插件」菜单选择「打开 Smart Caption for IINA」。

设置首项「语言」支持简体中文和 English。默认简体中文，覆盖升级沿用同一插件的偏好设置。切换语言不改写已有字幕、笔记和章节。英文界面下，新生成的章节、总结和 Storyboard 默认使用英文。IINA 插件菜单项在下次载入插件时更新。

也可以在 IINA 的插件设置中输入 [GitHub 仓库地址](https://github.com/Ledyce-Lee/IINA-Smart-Caption)进行安装。如需安装指定版本，请从 [Releases](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases) 选择对应的安装包。

## 首次配置

> 配置遇到困难时，可以请 Codex 或 Claude Code 协助排查，分享报错信息前请先隐藏 API 密钥。

打开一个本地视频，保持播放窗口开启，再进入 **IINA → 设置 → 插件 → Smart Caption for IINA → Preferences**。浏览字幕、本地搜索、循环播放和记录笔记都无需密钥。其余功能按需配置。

[ASR 配置](#asr) · [LLM 配置](#llm) · [Agent 配置](#agents) · [DeepL 配置](#deepl) · [FFmpeg 配置](#ffmpeg) · [对话扩展](#extensions)

<a id="asr"></a>

### 1. ASR 配置 · 从声音生成字幕

下面三种方式任选一种。先用十几秒的本地视频试跑。云端识别会上传音频，按服务商规则计费。**ASR 和 LLM 的密钥、模型分别保存**，即使使用同一家服务商，也要分别填写。

#### 方式 A · VideoCaptioner

1. 按[第 5 节](#ffmpeg)安装 FFmpeg。插件调用 [VideoCaptioner 命令行程序](https://github.com/WEIFENG2333/VideoCaptioner/blob/master/docs/cli.md)。如果已经安装，先运行下方第二组命令，能看到帮助就不用重装。
2. 在 macOS「终端」逐行运行。这里用 [uv](https://docs.astral.sh/uv/guides/tools/) 单独管理 [VideoCaptioner](https://pypi.org/project/videocaptioner/) 的 Python 环境。已安装 uv 可跳过第一行。

```sh
brew install uv
uv tool install --python 3.12 videocaptioner
uv tool update-shell
```

3. 重新打开终端，检查安装路径和当前版本的引擎列表。

```sh
command -v videocaptioner
videocaptioner transcribe --help
```

4. 在「ASR 配置 → VideoCaptioner」点「自动识别」。如果没有填入路径，把第一条命令输出的完整路径粘贴到「本地路径」，末尾应为 `videocaptioner`。若第一条没有输出，用 `uv tool dir --bin` 查看安装目录，在其后加上 `/videocaptioner`。
5. 只勾选帮助中 `--asr` 列出的引擎。中英文可先试必剪（`bijian`）或剪映（`jianying`），这两种会联网。Whisper API 的密钥需在 VideoCaptioner 中另行配置。若列表没有 `faster-whisper`，请勿勾选 Faster Whisper。
6. 回到「Caption → 识别 → VideoCaptioner」，选择已勾选的引擎和语言，开始识别。插件会尝试把 `视频名.smart-caption.srt` 写到视频旁并自动加载。若写入失败，先确认视频所在文件夹允许写入。

#### 方式 B · Apple 本地识别

需要 macOS 26、支持 SpeechAnalyzer 的 Xcode 命令行工具和 FFmpeg。未安装命令行工具时，在终端运行 `xcode-select --install` 并完成系统提示。在「Apple SpeechAnalyzer」保留自定义路径为空，选择默认语言，点「检查本地环境」。在「Caption → 识别 → Apple」指定视频语言。首次使用可能需要下载语言资源，Apple 方式不自动判断语言。

#### 方式 C · ASR 模型接口

在「ASR 配置 → ASR 模型」选择服务商，填入 **ASR API Key**。使用内置地址时保留默认接口格式。需要手动添加模型时，点「＋ 添加模型」，每行输入一个模型 ID。回到「Caption → 识别 → ASR Model」选择服务商和模型。

| 服务商 | 如何开通和填写 |
| --- | --- |
| [Groq](https://console.groq.com/keys) | 登录项目，点 Create API Key，命名后复制。插件已内置 `whisper-large-v3-turbo` 和 `whisper-large-v3`，可直接选择。 |
| [火山引擎豆包语音](https://docs.volcengine.com/docs/doubao-voice/quick-start-new-console?lang=zh) | 在豆包语音控制台开通[录音文件识别极速版](https://docs.volcengine.com/docs/doubao-voice/recording-file-recognition-lite-http?lang=zh)（`volc.bigasr.auc_turbo`），在 API Key 管理页创建密钥。填写新版 API Key，旧版 App ID 和 Access Token 不适用。 |
| OpenAI、SiliconFlow | 从下表取得密钥，选择「音频转录」，添加账号可用的语音转录模型，例如 OpenAI 的 `whisper-1`。SiliconFlow 国际站的 ASR URL 填 `https://api.siliconflow.com/v1/audio/transcriptions`。 |
| OpenRouter | 从下表取得密钥，保留「音频对话」，选择明确支持 `input_audio` 的模型。普通文字聊天模型不能识别音频。 |
| 自定义 | 填写完整的转录或音频对话接口 URL，选匹配的格式并添加模型 ID。本地免鉴权服务可留空密钥。 |

<a id="llm"></a>

### 2. LLM 配置 · 问答、总结与章节

**以 OpenRouter 为例**，从申请密钥到验证只需选一个可用模型。

1. 登录 [OpenRouter 密钥页](https://openrouter.ai/settings/keys)，创建密钥，命名为 Smart Caption。按需设置额度上限，复制新密钥并妥善保管。也可参考[官方入门示例](https://learn.openrouter.ai/courses/first-request/create-an-api-key)。
2. 在「LLM 配置 → 服务商」选 OpenRouter，把密钥粘贴到「API Key」。使用官方服务时「API URL」留空。不要在密钥前添加 `Bearer`。
3. 从 [Models](https://openrouter.ai/models) 打开一个账号有权使用的模型，复制形如 `厂商/模型名` 的完整 ID。已有列表中有目标模型就直接使用，否则点「＋ 添加模型」粘贴 ID。不要粘贴网页地址或模型展示名称。
4. 确认「在 Chat 中启用 OpenRouter」已勾选。回到 Chat，在底部依次选择 OpenRouter 和该模型。选中两句字幕后点「提问字幕」，发送「请用一句话概括这两句」。收到与原文相符的回复后，再尝试全片总结或章节生成。

其他服务商采用相同流程，在「服务商」中选对应名称即可。**先检查 API 额度、费用和模型访问权限**。已购买聊天应用订阅也请单独确认 API 是否可用。

| 服务商 | 获取 API Key | 插件填写要点 |
| --- | --- | --- |
| OpenRouter | [Keys](https://openrouter.ai/settings/keys) → 创建密钥 | 使用完整模型 ID，保留厂商前缀。 |
| SiliconFlow | 登录[中国站](https://cloud.siliconflow.cn/account/ak)或[国际站](https://cloud.siliconflow.com/account/ak)，在 API 密钥页新建并复制。 | 中国站使用默认地址。国际站填写 `https://api.siliconflow.com/v1/chat/completions`。密钥与站点必须一致。 |
| OpenAI | 在 [API 平台](https://platform.openai.com/api-keys)选择项目，点 Create new secret key。 | 添加该项目可用且支持 Chat Completions 的模型 ID。 |
| Claude | 在 [Claude Console](https://platform.claude.com/keys/api-keys) 点 Create key，为使用的工作区创建[开发者密钥](https://platform.claude.com/docs/en/get-api-key)。 | 选择 Claude，填写支持 Messages 的模型 ID。使用 Claude Code 登录的用户也可以改走第 3 节。 |
| Gemini | 在 [Google AI Studio](https://aistudio.google.com/apikey) 创建 API Key，选择或导入 Google Cloud 项目。 | 从[模型目录](https://ai.google.dev/gemini-api/docs/models)复制模型代码，保留默认接口地址。 |
| Zhipu 智谱 | 进入 [BigModel 项目管理](https://bigmodel.cn/usercenter/proj-mgmt/apikeys)，在 API Keys 新建密钥。 | 选择 Zhipu，添加已开通的通用 API 模型 ID。 |
| DeepSeek | 在 [开放平台](https://platform.deepseek.com/api_keys)创建 API Key，命名并复制。 | 按[官方示例](https://api-docs.deepseek.com/)填写当前支持的模型 ID。 |

使用 **llama.cpp** 时，先在 Desktop 中启动模型，再到「LLM 配置」选择 llama.cpp。地址留空使用 `http://127.0.0.1:9931`。独立运行的 [llama-server](https://github.com/ggml-org/llama.cpp/tree/master/tools/server) 或其他提供 OpenAI 兼容接口的前端，可以填服务地址（如 `http://127.0.0.1:8080`）、以 `/v1` 结尾的地址或完整的 Chat Completions 地址。按需填写密钥。打开 IINA 播放窗口，点击「导入模型列表」或手动添加准确的模型 ID，再勾选「在 Chat 中启用 llama.cpp」。

导入时保留已有模型，合并服务 `/v1/models` 返回的列表。若列表为空，请确认模型已注册到当前服务。图片需要视觉模型及其所需的配套投影文件。Chat 优先读取模型声明的输入类型，缺少信息时允许尝试发送图片。直接发送视频或音频需要服务明确声明支持。MCP 需要模型和对话模板支持工具调用，请在插件内按轮选择工具。Desktop 自己的 MCP 配置不会自动导入。

使用本机 **oMLX 或 Ollama** 时，先启动服务并加载模型。选择对应服务商，添加本地模型的完整名称，免密服务需手动勾选「在 Chat 中启用」。默认端口分别为 `8000` 和 `11434`。自定义兼容服务须填写完整的 Chat Completions 地址，例如 `http://127.0.0.1:8000/v1/chat/completions`。

若下拉框中没有服务商，检查是否已启用且至少添加了一个模型。认证失败时核对密钥所属项目和接口地址。提示模型不存在时，从服务商控制台重新复制模型 ID。仅文字模型可以做总结，解读截图需要支持图片的模型。

<a id="agents"></a>

### 3. Agent 配置 · 使用已登录的命令行工具

如果已配置普通 LLM 且不打算使用 Agent，可跳过本节。插件调用本机已登录的 CLI，无需在 LLM 区重复填写密钥。需要 `/usr/bin/python3`。使用 Codex 时还需安装 [codex-acp](https://github.com/agentclientprotocol/codex-acp)，已有 npm 可运行 `npm install -g @agentclientprotocol/codex-acp`。

1. 打开一个 IINA 播放窗口。在插件偏好设置的「LLM 配置」下方找到「Agent 配置」，选择 Codex、Claude Code 或 OpenCode。先在对应的 CLI 中完成登录。
2. 点「自动查找」读取路径和模型，或手动输入可执行文件的绝对路径，点「读取模型」。只选择可信的 CLI，路径不带启动参数。读取会建立空会话，不提交字幕、图片或问题。可点「取消等待」或切换 Agent，之前的结果不会覆盖新选择。
3. 从 CLI 返回的列表勾选想用的模型，再勾选「启用」。可按模型 ID、服务商搜索，或仅看已选。三个 Agent 分别保存。修改路径后需重新读取和勾选，取消最后一个勾选会关闭该 Agent。
4. 在 Chat 的服务菜单选「Agent: Codex」等条目，再选具体模型。在设置的「Agent 配置」中选择已勾选的模型，点「测试连接」检查程序、模型和目录。模型列表代表 CLI 提供的选项，账号权限、余额和图片能力仍以实际调用为准。选择失效时插件停止发送，不自动换模型。

| Agent | 支持的路径与连接方式 |
| --- | --- |
| Codex | 自动查找 [codex-acp](https://github.com/agentclientprotocol/codex-acp)。也可指定 codex，仍需安装适配器。连接后请求 read-only 模式。 |
| Claude Code | 查找 claude 命令或 Claude 桌面应用下载的 CLI。通过 [Claude Code 的流式接口](https://code.claude.com/docs/en/cli-reference)读取模型，排除随设置变化的 default。使用 dontAsk、关闭内置工具和会话持久化。 |
| OpenCode | 查找 opencode 或 OpenCode.app 中的 opencode-cli，自动加上 [acp 参数](https://opencode.ai/docs/acp/)，连接后切换到 plan。 |

普通问答使用 /usr/bin/python3，在临时目录为每次请求新建会话。点击「追问」时会按原有规则附上上一轮语境。Agent 可以接收问题、预设、字幕和支持的媒体类型。引用视频时先将胶卷转成图片帧。智能章节、总结、字幕翻译与优化、导出文稿和 AI 检索都能使用已勾选的 Agent 模型。这些任务只传文字，不继承 Chat 工作目录、扩展或附件。Storyboard 的目录权限单独选择。使用 Agent 时不叠加插件的搜索、MCP、Skill 和推理开关。

#### 在 Chat 中执行任务

选择 Agent，在「对话扩展」的「权限模式」中选择「读写」，核对工作目录和审批方式，再发送任务。「只读」允许 Agent 查询授权目录中的资料。「隔离」只提供对话引用内容。读写会启动真实 CLI 会话，已有授权可能直接生效，请只选择可信目录。

勾选视频所在文件夹后，读写模式会把当前本地媒体路径加入普通文字请求。跟随字幕或浏览字幕时，插件将可读的完整字幕写成临时 SRT，供 Agent 按需读取。片段仍按选区发送。选择「不引用」不会删除会话之前见过的内容。CLI 可根据要求调用工具、运行命令和修改文件，能访问的范围取决于 CLI 和系统权限，工作目录不构成访问边界。模型服务可能接收文件内容。

| Agent | 默认 Ask for Approval | 其他模式 |
| --- | --- | --- |
| Codex | 直接调用本机 codex app-server。工作区内可读写和执行命令，需审批时由你决定。 | Approve for Me 使用自动审核。 |
| Claude Code | 使用 stream-json 和 manual，将待审批工具交给你处理。 | Accept Edits、Auto、Plan，取决于账号与版本。 |
| OpenCode | 使用 ACP 和 Build，按原生规则请求审批。 | Plan。当前 ACP 接口没有终端的 --auto 选项。 |

点击工具行查看操作详情。审批时核对命令、文件和目录，按实际选项回复。Codex 和 Claude Code 发来结构化问题时可选答案或输入文字。普通文字追问直接在输入框回答。正在运行时，点「追加」发送文字，Codex 尝试加入当前任务，OpenCode 和 Claude Code 会显示「已排队」，当前任务完成后按输入顺序合并为下一条消息发送。追加消息沿用当前任务的上下文。

同一窗口保留会话。在对话扩展点「新建会话」，下一条消息会开启独立会话，保留当前目录和审批方式。点「重置目录」会清除临时目录，恢复设置中保存的目录并刷新视频路径。授权范围变化时，审批方式恢复为 Ask for Approval。取消、切换媒体或服务、更换工作目录、模型或权限、刷新聊天和关闭窗口都会结束当前执行会话。已经发生的文件修改不会撤销。CLI 自身的历史和授权按各自设置保留。

<a id="deepl"></a>

### 4. DeepL 配置 · 翻译字幕

1. 登录已开通 DeepL API 的账号，打开[账户 → API Keys & Limits](https://support.deepl.com/hc/en-us/articles/360020695820-API-key-for-DeepL-API)，点 Create key，命名并复制翻译密钥。
2. 在「DeepL → API Key」中粘贴，保留 API URL 为空。插件会为以 `:fx` 结尾的密钥选择 Free 接口，其余使用标准付费接口。
3. 载入文字字幕，在「Caption → 翻译」选择 DeepL 和目标语言，用短片检查译文。若只用 LLM 翻译，可以跳过本节。

<a id="ffmpeg"></a>

### 5. FFmpeg 配置 · 识别、抽帧、导出与合并

1. 打开「终端」，先运行 `brew --version`。如果找不到 brew，请按 [Homebrew 官网](https://brew.sh/zh-cn/)安装，并执行安装结束时 Next steps 给出的环境配置命令，重新打开终端。
2. 已有 FFmpeg 可跳过第一行。安装后检查两个程序是否都能显示路径和版本。

```sh
brew install ffmpeg
command -v ffmpeg
command -v ffprobe
ffmpeg -version
ffprobe -version
```

3. 保持 IINA 播放窗口开启，在偏好设置的 DeepL 下方找到「FFmpeg」，点「自动查找」。若没有找到，填写 `command -v ffmpeg` 返回的完整路径。Apple 芯片常见 `/opt/homebrew/bin/ffmpeg`，Intel 常见 `/usr/local/bin/ffmpeg`。请填到文件名，字段中不加引号或参数。
4. 插件会在同一目录查找 `ffprobe`。若提示缺少它，请核对两条路径的目录是否一致。用 [Homebrew](https://formulae.brew.sh/formula/ffmpeg) 安装后，也可以运行 `ls "$(brew --prefix ffmpeg)/bin/"`，确认两个程序都在，再将该目录下的 ffmpeg 完整路径填入设置。
5. 在一段带字幕的本地视频中选择两行，点「导出片段」检查预览。试导出一个短片，确认 MP4 能播放、声音正常，勾选独立字幕时还应得到对应的 SRT。

<a id="extensions"></a>

### 6. 对话扩展 · 按需启用

联网搜索可沿用 OpenRouter 配置。使用 Tavily 时登录 [Tavily 控制台](https://app.tavily.com/)，在 API Keys 中复制或创建密钥，粘贴到「对话扩展 → 联网搜索 → Tavily API Key」。MCP 可填服务配置或 JSON 文件绝对路径，Skill 每行填写一个目录。回到 Chat 的扩展菜单选择本次要使用的项目。只需字幕问答时可全部留空。

## 功能与进阶设置

### 推理等级

Chat 推理等级菜单优先选中接口返回的具体档位。OpenCode 只返回 default 时，插件依次选用可用的 medium、high 或首个档位，并将其随问题发送。支持 none 的模型可选择「关闭」。Codex 的 gpt-6.3-astra 先显示六档，再按当前会话更新。其他接口未提供具体值时保留原有自动行为。手动选择优先于后台读取，Agent 在提交问题前校验档位。

常规服务按模型目录或接口支持范围提供选项，相关说明见 [OpenAI](https://developers.openai.com/api/docs/guides/latest-model?model=gpt-5.2)、[Gemini](https://ai.google.dev/gemini-api/docs/thinking) 和 [Claude](https://platform.claude.com/docs/en/build-with-claude/effort)。

### Agent 的工作目录权限

在「Agent 配置」中选择 Agent，再设置「工作目录权限」。各 Agent 独立保存，旧配置升级后默认隔离。更换已验证的 CLI 路径会恢复隔离。选择只读或读写后，可勾选「视频所在文件夹」，也可以输入其他目录的绝对路径或 `~/Documents/资料`，按回车或点「添加目录」。可重复添加，点「移除」只取消授权，磁盘文件保留。

| 选项 | 插件允许的操作 |
| --- | --- |
| 隔离 | 不提供工作目录。仍可使用本轮引用的字幕、图片和音频。 |
| 只读 | 按提问需要列出授权目录及子目录、读取文本或提取 PDF 文字。 |
| 读写 | 允许 Agent 通过原生 CLI 使用工具、执行命令、读取和修改文件，默认 Ask for Approval。 |

只读和读写共用目录列表。默认勾选视频所在文件夹，也可取消勾选并指定其他目录。临时目录可按回车或点加号添加，点减号移除。只读和读写之间切换时保留临时路径，切到隔离、刷新会话、更换 Agent 或媒体后清除。更换权限和目录会结束原有执行会话。

视频目录随当前本地媒体切换。勾选后它排在第一位，否则按添加顺序使用第一个目录作为默认工作目录。播放网络媒体时请取消视频目录并指定其他目录。可用设置中「Agent 配置」的「测试连接」检查模型、权限和有效目录数。测试不会列出目录内容。切换为隔离后，已添加的路径保留但不再提供给新请求。

建议先用只读模式提问「列出视频目录下的 Markdown 文件，结合会议笔记概括这段字幕」。需要落盘时再开启读写，并明确指定文件，例如「将结论保存到视频目录的会议摘要.md」。读写模式下，文件操作成功即落盘，取消提问不会撤销已经完成的写入。

只读模式下，插件为目录分配 D1、D2 等编号，按需处理模型发出的目录请求。CLI 进程在独立临时目录运行，插件不把完整路径作为提示词发送。文件名、目录名与读取的内容可能被 CLI 保存或发送至云端。目录操作依赖模型遵循请求格式，可能产生多轮调用，每次提问最多12次目录操作。支持不超过2 MB 的 UTF-8 文本，PDF 文字提取需安装 pdftotext，提取后的文本同样限制为2 MB。目录内隐藏项、链接、目录外路径不可用。文件修改后请核对结果。

读写模式下，首个授权目录是 CLI 的启动目录，其他授权目录也会告知 Agent。Codex 使用额外可写目录，Claude Code 使用 --add-dir。OpenCode 通过 ACP 设置主目录，操作其他路径时仍可能要求审批。实际工具访问范围取决于 CLI 自身的沙盒和授权配置。

### 字幕上下文与还原

字幕上下文默认为 51,200 字符。右侧「还原」只重设这一个值。模型或任务本身的分批上限仍然适用。

设置页末尾的「还原」提供四个范围。还原配置前请确认范围，操作后设置页会重新载入。已保存的字幕、章节、图片、笔记及其文件索引均保留。

- **清除缓存**清理已打开播放器的字幕解析、AI 检索、文稿分批和模型目录缓存。保留设置、聊天附件和运行中的任务。
- **还原常规设置**保留 ASR 模型、LLM、Agent、DeepL、联网搜索、MCP 和 Skill 七类配置。语言、外观、预设、路径、VideoCaptioner、Apple、FFmpeg 和 Merge 等设置恢复默认。
- **还原特定配置**只还原上述七类中的一类，包括该类保存的密钥。
- **全部还原**恢复所有配置的默认值并清除临时缓存。

### Smart Timeline 智能章节

载入主字幕后，点 Caption 底部最左侧的目录图标。首次使用时选模型和章节数量，点「确认」。点章节标题跳到开头，点左边的箭头展开原字幕，点具体句子可精确跳转。再点目录图标回到普通模式。查看目录不会更换 IINA 的字幕轨。

本地视频或音频旁会生成 `视频名.smart-caption.chapter.json`。文件包含主字幕全文、时间轴、标题、简介和起始行。再次打开时自动读取与当前媒体文件名和字幕内容相符的最新编号版本，并按当前字幕延迟校正跳转时间。点「重新生成」会另存 `chapter1.json` 等版本，保留旧文件。分享时请留意文件包含字幕正文。

### Gallery 扩展与 Storyboard

点「访达」右侧的拼图图标，选择 Merge 合并视频，或选择 Storyboard 生成图文笔记。需要本地视频和文字字幕。可让模型自动判断内容类型，也可直接选择成稿用途。

- **课程讲义**围绕概念、条件、推导和例子连续讲解。可在写作重点中填「保留老师的折旧算例，解释利润和现金流的区别」。
- **剧情详解**按揭示顺序梳理人物关系、行动、转折和后果。可填「主要跟随女主角的视角，说明她在什么时候发现了哪些线索」。

「内容设置」可调整章节数量、正文详略和插图数量。模型先规划全片目录，再分批阅读各章原字幕，结合上文续写。长视频规划目录时可能使用均匀抽样的字幕。配图时会暂时暂停并跳转截图，去重后恢复播放位置。只需文字时选择「纯文字」，跳过截图。完成后点「打开笔记」阅读 `视频名.storyboard.md`，原有 `.film.md` 仍可打开。

默认由模型根据文字写作，截图在本机插入。要让模型实际看图，请使用能接收图片的模型，勾选「将关键帧发给模型解读」。插件会将去重后的截图按每批最多4张发送，附上相应正文与时间，模型可补充图表、操作或情节细节。画面解读失败时保留正文和插图并提示。分章和读图都可能增加请求次数和费用。

Storyboard 中的 Agent 默认隔离。选只读或读写后，目录栏留空表示当前视频所在文件夹，也可以点文件夹图标另选一个目录。只读允许按需读取该目录的资料，笔记仍由插件保存到 Note 指定位置。读写将本次 Markdown 新建在授权目录中，文件名由插件决定，模型不能覆盖或删除文件。插图仍在原 Note 图片目录。任务结束或关闭设置后权限恢复隔离。

允许目录访问且勾选画面解读时，支持图片的 Agent 还可以通过插件请求授权目录内视频的指定帧，需 FFmpeg 支持 fd 输入，每次模型请求最多3帧。只授权你愿意提供给所选模型的资料。这里的隔离范围是插件的目录接口，CLI 仍使用自身的账户和配置。

### 搜索字幕

在 Caption 按 ⌘F 或点底部放大镜。点击结果跳转，点「选取」可继续循环、提问或导出。载入双字幕时，输入框旁可切换主、副轨道。

**搜索**在本机匹配字幕原文，按播放顺序只显示命中段落。空格或 AND 要求关键词同时出现，OR 匹配任一关键词。AND 优先于 OR。例如「黄金 AND 美元 OR 原油」会找到同时包含黄金和美元的字幕，以及包含原油的字幕。英文短语可用双引号括起来。

**AI 检索**可输入问题或关键词，选择服务商和模型后点「开始检索」。插件会把问题和当前轨道的完整字幕分批发给所选模型，可能产生多次调用费用。模型结合上下文判断同音误识别、缩写和语义关联。插件校验返回的字幕编号，剔除越界或重叠结果，按模型给出的相关度从高到低显示原文。检索过程中可随时停止。不会发送音频或视频，也不会修改原字幕。

检索时可先查看标为「本地匹配」的预览。插件优先处理可能相关的批次，普通服务最多同时请求3批，Agent 最多2批。点击命中跳转后，后台继续检索。再点放大镜会保留问题、结果、排序和浏览位置。当前窗口在内存中保留最近8组已完成的查询，按轨道、服务商、模型和问题区分。点「重新检索」可主动更新。换视频或重新载入字幕后清空。

本地搜索和 AI 检索都能点「选取全部」，包括尚未滚动到的结果。重叠的句子只计一次，选区按播放顺序排列，仍可逐句取消。AI 结果可以在时间顺序和相关度之间切换，无需再次请求模型。

### 导出文稿

在 Caption 点「文稿」选择模型和导出格式。插件先分批安排标点和段落，然后根据全篇摘录整理章、节与编号。Markdown 使用二级和三级标题，纯文本和剪贴板保留编号。较短的文稿按篇幅简化层级。全篇目录不可用时，插件按篇幅合并已完成的候选标题。

勾选「优化字幕」会额外调用所选模型校订导出副本，清除口癖、结巴和明显的识别错误。默认关闭。原字幕与播放轨道保持不变，涉及人名、术语和数据的句子请核对原话。

### 选择字幕与操作片段

Caption 左上角保留刷新、识别、翻译和优化。载入文字字幕后，右侧出现「选择」和「文稿」。普通模式下点击字幕跳转。点「选择」后，整行都可勾选或取消，拖过多行可批量勾选或取消。按住 Shift 点击另一行可连续选择或取消。⌘A 全选，⇧⌘A 清空，Esc 停止循环或退出选择。

底部的「循环播放」可按顺序复读选中部分。「提问字幕」只带入选中的字幕，「引用片段」同时带入字幕和视频。选择不连续的字幕时，视频会按原片顺序拼接，跳过中间未选的段落。片段问答仍可使用对话扩展。菜单会标出「已选片段」，改选其他字幕来源会替换当前字幕引用，保留独立的视频附件。

点击「导出片段」后，每段占一行。点击左侧编号或相应时间框，上方胶卷会切换到该段。拖动两端或输入起止秒数即可微调。「查看全片」可以扩大范围。底部的「循环预览」会依次播放调整后的片段。

「导出独立字幕」和「视频拼接导出」默认都勾选。取消拼接后，每段单独保存为 H.264 MP4，并在启用字幕导出时生成从该段起点计时的 SRT。拼接时按原片顺序重排时间，跳过未选区间。导出优先使用正在播放的内置音轨，否则使用第一条内置音轨。文件保存在原视频目录，遇到同名文件自动编号。

### 在 Chat 引用视频、音频与图片

点击输入框旁的媒体按钮。视频和音频都有「过去片段」「选择片段」「浏览」「不引用」。打开「过去片段」时即固定终点，默认向前截取10秒，可选15、30、60秒或手动输入。「选择片段」和「浏览」可用胶卷调整起止位置，纯音频文件显示波形。图片可选当前画面、Gallery 或本地图片，也可按 ⌘V 添加。各栏的「不引用」只清除相应类型。

**视频和声音单独选择。** Chat 引用视频时只发送画面。如需同时分析声音，请在音频栏另选片段。点击音频卡片可以试听。点击视频胶卷可预览，右上角可切换为1至24张图片帧。切换后保留其他引用。缩略图支持预览、删除和拖动排序。

聊天视频在本机压缩为无声 MP4，单段或拼接后总长最多120秒，文件最多12 MB。音频单次最多120秒，以16 kHz 单声道 WAV 发送。预览和抽帧不向模型上传文件。已发送媒体的预览使用临时缓存，切换媒体、刷新会话或缓存淘汰后可能需要重新选择。

音频请求按服务使用 [Gemini 音频输入](https://ai.google.dev/gemini-api/docs/audio)、[OpenRouter 及兼容接口的音频输入](https://openrouter.ai/docs/guides/overview/multimodal/audio) 或 [ACP 音频](https://agentclientprotocol.com/protocol/content)。Agent 只有在读取模型时声明支持音频才可接收音频。升级后可重新读取模型来更新能力信息。Claude Code 的当前连接方式不接收原始音频。

发送前检查模型是否接受视频、音频、图片或多图。遇到不兼容的模型，引用会留在输入框里。OpenRouter 优先读取模型目录的输入类型，目录缺失、使用自定义端点或判断多图数量时会参考模型标识，可能与服务实际能力不同。视频请求使用 [OpenRouter 视频输入格式](https://openrouter.ai/docs/guides/overview/multimodal/videos) 或 [Gemini 视频输入格式](https://ai.google.dev/gemini-api/docs/video-understanding)。其他模型可改用图片帧。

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

模型回答以 Markdown 显示。对话扩展可按需展示接口返回的推理文本和工具调用信息。插件要求模型将每项视频结论标为 `([mm:ss]-[mm:ss])` 或 `([hh:mm:ss]-[hh:mm:ss])`，并把该时间范围渲染为跳转链接。超长字幕会按设置的字符上限截取：一般问答优先传递与问题相关的字幕片段，总结则均匀覆盖全片。片段问答会在超过限制时提示缩短选区。API URL 留空时使用各服务商的官方 Chat Completions URL。

## 图片与对话扩展

用 IINA 打开本地照片，进入 Chat，点击图片按钮 → 用当前图片提问。也可直接发送文字。图片选择、拖入和粘贴可接收 HEIC、HEIF、AVIF 等格式，根据实际文件内容解码。常见模型使用 JPEG 或 PNG；可直传的格式随模型接口选择。动图在需要兼容转换时发送静帧。超过12 MB的发送副本会缩放，拖入上限64 MB，更大的文件可通过“浏览”打开。Image I/O 解码 HEIF/AVIF 失败时可使用 设置中指定的 FFmpeg，或 Homebrew 安装路径。格式转换产生的文件在请求准备后清理。

保存对话并选择插入图片时，当前照片、从原生浏览面板选择的原图直接写入相对链接。移动照片时请同步更新笔记链接。剪贴板和网页视图中拖入的文件只有图像数据，会按需写为附件。视频截图继续使用原有保存规则。

在插件设置中，前往「截图」和「字幕上下文」之间的「对话扩展」保存配置，在 Chat 输入框旁点击滑杆图标，选择本次会话需要的功能。引用字幕可选不引用、跟随视频或浏览外部字幕。常规模型问答会自动附带当前媒体的文件名。新会话、刷新对话或切换媒体会重置联网搜索、字幕引用、MCP 和 Skill 的选择。所有扩展关闭时不启动扩展进程或连接工具服务。扩展运行使用 macOS 可用的 /usr/bin/python3（如系统提示，请安装 Apple Command Line Tools）。

在「引用字幕」下方，可以选择「不显示」「仅显示 CoT」或「全部显示」。初次打开窗口时默认为「不显示」。选择应用于后续的提问和总结，启用 CoT 显示时，新回答的推理内容默认展开。可用模型状态旁的按钮分别展开或收起推理与工具调用。显示选项不改变本轮启用的工具，复制与保存仍只包含回答正文。「模型推理」另设「自动」「强制开启」「关闭」，具体可用项由当前服务与模型决定。

- 联网搜索可选 OpenRouter 原生搜索，或独立 Tavily 兼容服务。独立搜索需要配置密钥，并单独填写要发送给搜索服务的查询词。查询结果的标题、链接和短摘录会提供给当前模型；原生搜索可产生服务商费用。
- 兼容 OpenAI、Anthropic、Gemini 的工具通过各自的消息协议往返。oMLX 始终保留 tool_choice=none，通过文本 JSON 指令调用本轮选中的工具，避免与服务端 MCP 混用。效果取决于模型遵循指令的能力。工具模式按轮请求，工具运行完后一次显示最终回答。
- MCP 设置接受标准 mcpServers JSON 对象或配置文件的绝对路径。远程服务填写 url、可选 headers，本地服务填写 command、args 和可选 env，推荐绝对可执行文件路径。打开服务目录时查询工具，实际发送时只暴露勾选项。每轮独立建立 MCP 会话，支持 stdio 和 Streamable HTTP。服务需提供 tools/list 和 tools/call；认证使用静态请求头。服务可选的 imageArgument 指定接收图片的参数名。模型用1开始的附件编号填写该字段，插件只为本轮已选服务将编号替换成对应图像的 data URL。勾选这类工具即允许它接收相应附图。
- Skill 每行一个目录，可指向含 SKILL.md 的目录或其父目录。按需读取选中的指令和其中链接的 references 下的 Markdown／文本资料。不会运行 Skill 脚本。指令和搜索上下文合计最多10000字符，工具返回合计最多8000字符，每次回答最多5轮模型请求、8次工具调用。

## 仓库结构

| 路径 | 从哪里开始看 |
| --- | --- |
| `Info.json`、`main.js` | IINA 加载插件的清单与入口。播放器事件、字幕处理、媒体合并和文稿生成由主进程处理。 |
| `ui/` | 主窗口、偏好设置页面，以及由窗口加载的脚本和样式。修改界面可从 `window.html` 或 `preferences.html` 开始。 |
| `helpers/` | 由主进程调用的本机工具，负责图像转换、图片指纹、Apple 语音识别和对话扩展。 |
| `tests/` | 字幕检索、媒体导出和界面事件的本地回归检查。 |
| `CHANGELOG.md` | 插件功能和版本更新记录。 |

### 本地回归测试

在仓库根目录运行 `node tests/segments.cjs` 验证检索、引用、时间范围和模拟播放器请求。运行 `node tests/segments.cjs --media` 额外调用本地 FFmpeg 和 ffprobe 测试抽帧与导出。运行 `node tests/references-ui.cjs` 验证模拟界面事件。测试不会调用在线模型。

### 从源码打包

在仓库根目录运行以下命令。命令从当前提交提取插件运行所需的文件，并在临时目录生成安装包。IINA 安装在其他位置时，请调整最后一行的应用路径。[IINA 打包说明](https://docs.iina.io/pages/creating-plugins.html#packing-a-plugin)

```sh
build_dir=$(mktemp -d)
mkdir "$build_dir/Smart-Caption-for-IINA"
git archive HEAD -- LICENSE Info.json main.js ui helpers | tar -x -C "$build_dir/Smart-Caption-for-IINA"
(cd "$build_dir" && /Applications/IINA.app/Contents/MacOS/iina-plugin pack Smart-Caption-for-IINA)
```

## 许可证

Smart Caption for IINA 采用 [MIT 许可证](LICENSE)。
