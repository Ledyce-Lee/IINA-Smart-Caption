# Smart Caption for IINA

**English** · [简体中文](README.zh-CN.md)　|　[Download 2.0.0](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases/download/v2.0.0/Smart-Caption-for-IINA-2.0.0.iinaplgz) · [Releases](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases)

Find a line in a video, replay the scene, and turn it into a note you can revisit. Smart Caption runs inside [IINA](https://iina.io/) 1.5.x on macOS. You can search text subtitles, loop clips and write notes without a model account.

## Install

1. [Download the plugin](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases/download/v2.0.0/Smart-Caption-for-IINA-2.0.0.iinaplgz) and open it with IINA. Choose **Replace** to upgrade, then restart IINA. The plugin keeps its identifier and existing preferences. A [SHA-256 checksum](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases/download/v2.0.0/Smart-Caption-for-IINA-2.0.0.sha256) is available for verification.
2. In **IINA → Settings → Plugins → Smart Caption for IINA → Preferences**, choose **English** in the first menu. The initial language is Simplified Chinese. Both languages ship in the same package.
3. Open a local video. If it already has a text subtitle track, select it in IINA. Press **Control + Shift + A** or open Smart Caption from the Plugins menu.

You can also install from the repository URL `https://github.com/Ledyce-Lee/IINA-Smart-Caption` in IINA’s plugin settings.

## First-time setup

> If you get stuck, ask Codex or Claude Code for help. Share this README and the error message, with keys and private filenames removed. Try “Check whether my Mac can find VideoCaptioner, FFmpeg and ffprobe. Show me the paths to enter in Smart Caption.” You can do this before setting up an agent in the plugin.

Keep a local video open in IINA while configuring the plugin. Automatic detection needs a player window. Open **IINA → Settings → Plugins → Smart Caption for IINA → Preferences**. Configure only what you plan to use.

| What you have or want | Where to start |
| --- | --- |
| Text subtitles and local search, playback loops or notes | No service required. Open Caption with Control + Shift + A. |
| No subtitles or only image-based subtitles | Set up [FFmpeg](#ffmpeg), then choose one [speech recognition method](#asr). |
| Questions, summaries, chapters or illustrated notes | Choose one [language model provider](#llm) or [agent](#agents). |
| Translate an existing track with DeepL | Set up [DeepL](#deepl) only. |
| Extract audio, export clips or merge videos | Set up [FFmpeg and ffprobe](#ffmpeg). |

<a id="asr"></a>

### 1. Speech recognition (ASR)

Pick one method below. Start with a short local video. Cloud recognition uploads audio and may incur charges. **ASR and LLM credentials and model lists are separate**, even when you use the same provider.

#### Option A · VideoCaptioner

Install FFmpeg as described in [section 5](#ffmpeg). Smart Caption calls the [VideoCaptioner CLI](https://github.com/WEIFENG2333/VideoCaptioner/blob/master/docs/cli.md). If it is already installed, skip to the second command block.

In Terminal, run each line below. [uv](https://docs.astral.sh/uv/guides/tools/) manages a separate Python environment for [VideoCaptioner](https://pypi.org/project/videocaptioner/). Skip the first line if you already have uv.

```sh
brew install uv
uv tool install --python 3.12 videocaptioner
uv tool update-shell
```

Reopen Terminal, then check the executable path and available engines.

```sh
command -v videocaptioner
videocaptioner transcribe --help
```

1. Under **Speech recognition (ASR) → VideoCaptioner**, click **Auto-detect**. If the field stays empty, paste the full path printed by the first command. If it prints nothing, run `uv tool dir --bin` and append `/videocaptioner` to the result.
2. Enable only engines listed under `--asr` in the help output. For Chinese or English, try Bijian (`bijian`) or Jianying (`jianying`). Both use online services. Whisper API requires separate credentials in VideoCaptioner. Leave Faster Whisper unchecked unless your CLI lists `faster-whisper`.
3. Choose **Caption → Transcribe → VideoCaptioner**, then choose the engine and language and start transcription. Look for a `.smart-caption.srt` file next to the video and a new subtitle track in IINA. Check folder write access if saving fails.

#### Option B · Apple SpeechAnalyzer

Local recognition requires macOS 26, an Xcode toolchain with the SpeechAnalyzer SDK and FFmpeg. If needed, run `xcode-select --install` and complete the system installer. Leave the custom helper path blank, choose a default language and check the local environment in preferences. Choose **Caption → Transcribe → Apple** and specify the spoken language. This mode does not detect it automatically. First use may download language resources.

#### Option C · ASR provider

Under **Speech recognition (ASR) → ASR models**, choose a provider and paste the **ASR API Key**. Keep the default protocol for built-in endpoints. If the model list is empty, click **Add model** and enter one model ID per row. Select the provider and model in **Caption → Transcribe → ASR Model**.

| Provider | Get access and choose a model |
| --- | --- |
| [Groq](https://console.groq.com/keys) | Sign in to your project, choose Create API Key, name it and copy the result. Select the built-in `whisper-large-v3-turbo` or `whisper-large-v3`. |
| [Volcengine](https://docs.volcengine.com/docs/doubao-voice/quick-start-new-console?lang=zh) | Enable [Doubao fast file transcription](https://docs.volcengine.com/docs/doubao-voice/recording-file-recognition-lite-http?lang=zh) (`volc.bigasr.auc_turbo`). Create an API key in the voice console. Legacy App ID and Access Token credentials are unsupported. |
| OpenAI or SiliconFlow | Get a key below. Use the audio transcription protocol and add a transcription model available to your account, such as OpenAI’s `whisper-1`. For SiliconFlow International use `https://api.siliconflow.com/v1/audio/transcriptions`. |
| OpenRouter | Get a key below. Keep the audio chat protocol and choose a model that accepts `input_audio`. |
| Custom | Enter the full endpoint, select the matching protocol and add a model ID. Local servers without authentication can use a blank key. |

<a id="llm"></a>

### 2. Language models (LLM)

**Example using OpenRouter**

1. Sign in to [OpenRouter Keys](https://openrouter.ai/settings/keys), create a key named Smart Caption, optionally set a budget and store the new key securely. See the [first key guide](https://learn.openrouter.ai/courses/first-request/create-an-api-key).
2. Choose **Language models (LLM) → Provider → OpenRouter**. Paste only the key, without `Bearer`. Leave API URL blank for the official endpoint.
3. Open [Models](https://openrouter.ai/models), choose a model your account can access and copy its full `provider/model` ID. Use the existing entry if present. Otherwise click **Add model** and paste the ID. A display name or web page address will not work.
4. Check **Enable OpenRouter in Chat**. Choose the provider and model at the bottom of Chat. Select two subtitle lines in Caption, send them to Chat and ask “Summarize these lines in one sentence.” Check the answer before running a full summary.

For another provider, follow the same steps with the matching provider selected. Check API billing, account limits and model permissions separately from any chat app subscription.

| Provider | Where to create the key | What to enter |
| --- | --- | --- |
| OpenRouter | [Keys](https://openrouter.ai/settings/keys) → Create key | Keep the provider prefix in model IDs. |
| SiliconFlow | Create a key in the [China](https://cloud.siliconflow.cn/account/ak) or [international](https://cloud.siliconflow.com/account/ak) console. | China uses the default URL. International keys require `https://api.siliconflow.com/v1/chat/completions`. |
| OpenAI | Pick your project in [API Keys](https://platform.openai.com/api-keys) and click Create new secret key. | Add a model ID that supports Chat Completions. |
| Claude | In [Claude Console](https://platform.claude.com/keys/api-keys), create a [developer key](https://platform.claude.com/docs/en/get-api-key) scoped to your workspace. | Choose Claude and enter a Messages model ID. Claude Code users can use section 3 instead. |
| Gemini | In [Google AI Studio](https://aistudio.google.com/apikey), create an API key and select or import a Google Cloud project. | Copy the model code from the [catalog](https://ai.google.dev/gemini-api/docs/models). Keep the default URL. |
| Zhipu | Open [BigModel project management](https://bigmodel.cn/usercenter/proj-mgmt/apikeys) and create an API key. | Choose Zhipu and enter a model ID available through the general API. |
| DeepSeek | Create and copy a key on the [API platform](https://platform.deepseek.com/api_keys). | Use a current model ID from the [API guide](https://api-docs.deepseek.com/). |

For **oMLX or Ollama**, start the server, load a model and enter its exact local name. Enable the provider manually if no key is required. The plugin defaults to ports `8000` and `11434` respectively. Custom providers require the full Chat Completions endpoint, for example `http://127.0.0.1:8000/v1/chat/completions`.

Missing provider? Check that it is enabled and has a model. For authentication errors check the project and endpoint. For an unknown model, copy the ID again from the provider. Image analysis requires a model that accepts images.

<a id="agents"></a>

### 3. Agents

Skip this if you only use an API provider. Agents use an existing CLI login and `/usr/bin/python3`. No additional LLM key is needed in Smart Caption.

1. Install and sign in to Codex, Claude Code or OpenCode. Codex also requires [codex-acp](https://github.com/agentclientprotocol/codex-acp). With npm installed, run `npm install -g @agentclientprotocol/codex-acp`.
2. In **Agents**, select the CLI and click **Find CLI**. Alternatively, enter the absolute executable path without arguments and choose **Load models**.
3. Check at least one returned model and enable the agent. Start with isolated access. Select a checked model and click **Test connection**. After a path change, reload and select the models again.
4. In Chat choose the agent, then the model. Try a short text question before granting folder access or attaching media.

<a id="deepl"></a>

### 4. DeepL

Sign in to an account with DeepL API access. Under [Account → API Keys & Limits](https://support.deepl.com/hc/en-us/articles/360020695820-API-key-for-DeepL-API), click Create key, name it and copy it. Paste it under **DeepL → API Key**. Leave API URL blank. Keys ending in `:fx` use the Free endpoint and others use the standard paid endpoint. Open text subtitles, choose **Caption → Translate → DeepL**, pick a language and check the result on a short video.

<a id="ffmpeg"></a>

### 5. FFmpeg and ffprobe

Run `brew --version` in Terminal. If the command is missing, follow [Homebrew’s instructions](https://brew.sh/), complete the shell setup under Next steps and reopen Terminal. Skip the first line below if [FFmpeg](https://formulae.brew.sh/formula/ffmpeg) is already installed.

```sh
brew install ffmpeg
command -v ffmpeg
command -v ffprobe
ffmpeg -version
ffprobe -version
```

1. Confirm both commands report paths and versions. With an IINA player open, go to **FFmpeg** below DeepL in preferences and click the lookup button.
2. If detection fails, paste the full path printed by `command -v ffmpeg`. Common paths are `/opt/homebrew/bin/ffmpeg` on Apple silicon and `/usr/local/bin/ffmpeg` on Intel. Include the executable name, without quotes or arguments.
3. The plugin looks for `ffprobe` in the same directory. If missing, compare the two paths. For Homebrew, run `ls "$(brew --prefix ffmpeg)/bin/"` and point the plugin to the ffmpeg executable there if both tools are present.
4. Select two subtitle lines on a local video, preview a clip and export it. Check the MP4 plays with sound and the SRT appears if separate subtitle export was enabled.

### 6. Chat extensions

Web search can use your configured OpenRouter account. For Tavily, sign in to the [dashboard](https://app.tavily.com/), create or copy a key under API Keys and paste it under **Chat extensions → Web search → Tavily API Key**. For MCP, enter server JSON or an absolute JSON file path. For Skills, list one directory per line. Choose extensions in Chat for the current conversation. All can stay off for basic subtitle questions.


## Start with a scene

| Goal | Where to start |
| --- | --- |
| Find a quote | In **Caption**, press ⌘F. Try `"cash flow" AND depreciation` or combine alternatives with `OR`. Click a result to seek. |
| Find an idea | Choose AI search and describe the topic. Local matches appear first. Reopen search after seeking to return to the same results. |
| Review a lecture | Click the chapter icon at the bottom left of **Caption**, choose a model and chapter count, then confirm. Expand a chapter to replay individual lines. |
| Study a passage | Select subtitle rows, including nonadjacent lines. Loop them, send them to **Chat**, or adjust the clip boundaries and export MP4 and SRT files. |
| Check an explanation | Attach an image or clip in **Chat**. Follow timestamp links in the response to compare it with the original scene. |
| Keep notes | Save answers and summaries as Markdown. In **Note**, edit the text, insert a screenshot at the playhead and follow time links back to the video. |

### Turn a video into illustrated notes

With a local video and text subtitles open, choose **Gallery → puzzle icon → Storyboard**. Select lecture notes for a continuous explanation or a plot walkthrough to follow events in order. Give the model a focus, such as “Keep the instructor’s numerical example and explain each step.” Adjust the chapter count, detail and illustrations in the content settings.

Storyboard plans the chapters, writes them in sequence and inserts screenshots locally. Capturing frames temporarily moves playback. Choose text only to skip capture. Enable frame analysis with an image-capable model if you want the model to interpret the actual slides or scenes. Open the resulting `.storyboard.md` in **Note**. Older `.film.md` files remain readable. The same puzzle menu also includes **Merge** for combining videos.

Screenshot deduplication uses the Swift toolchain. Chat extensions and agents use `/usr/bin/python3`.

## Data and permissions

Smart Caption requests file access for media, subtitles, notes and screenshots, network access for configurable services, and permission to display playback messages. Chapter files named `*.smart-caption.chapter.json` include the subtitle text. Check their contents before sharing.

AI search can send the entire subtitle track in batches. Cloud transcription sends audio. Attachments and optional Storyboard frame analysis can send media to the selected service. Long tasks may incur several billable requests. Review your provider’s terms and check generated claims against the source.

Agent directory access starts isolated. Chat and Storyboard can grant read-only or read/write access to selected folders. These controls govern the plugin’s file interface. The CLI still uses its own account and configuration. Use trusted executables, MCP servers and Skill folders. Writes already completed remain on disk if you cancel.

The subtitle context limit defaults to 51,200 characters. Reset it independently or use the reset panel at the end of preferences. You can clear temporary caches, restore general settings while keeping service configurations, reset one group (ASR models, LLM, Agent, DeepL, web search, MCP or Skill), or restore all preferences. Saved notes and media files are preserved.

## Development

The manifest and entry point are `Info.json` and `main.js`. Window and settings files live in `ui/`, with local helpers in `helpers/`. Run the existing checks from the repository root.

```sh
node tests/references-ui.cjs
node tests/segments.cjs --media
```

Omit `--media` to skip FFmpeg and ffprobe. The tests use simulated model responses. To package the committed runtime with IINA installed in Applications, run the following commands.

```sh
build_dir=$(mktemp -d)
mkdir "$build_dir/Smart-Caption-for-IINA"
git archive HEAD -- Info.json main.js ui helpers | tar -x -C "$build_dir/Smart-Caption-for-IINA"
(cd "$build_dir" && /Applications/IINA.app/Contents/MacOS/iina-plugin pack Smart-Caption-for-IINA)
```

Starting with 2.0.0, release tags use `vMAJOR.MINOR.PATCH`. Increment the integer `ghVersion` for each update. Publish the package and its checksum on GitHub Releases.
