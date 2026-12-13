# Smart Caption for IINA

**English** · [简体中文](README.zh-CN.md)　|　[Download 2.0.0](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases/download/v2.0.0/Smart-Caption-for-IINA-2.0.0.iinaplgz) · [Releases](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases)

Find a line in a video, replay the scene, and turn it into a note you can revisit. Smart Caption runs inside [IINA](https://iina.io/) 1.5.x on macOS. You can search text subtitles, loop clips and write notes without a model account.

## Install

1. [Download the plugin](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases/download/v2.0.0/Smart-Caption-for-IINA-2.0.0.iinaplgz) and open it with IINA. Choose **Replace** to upgrade, then restart IINA. The plugin keeps its identifier and existing preferences. A [SHA-256 checksum](https://github.com/Ledyce-Lee/IINA-Smart-Caption/releases/download/v2.0.0/Smart-Caption-for-IINA-2.0.0.sha256) is available for verification.
2. In **IINA → Settings → Plugins → Smart Caption for IINA → Preferences**, choose **English** in the first menu. The initial language is Simplified Chinese. Both languages ship in the same package.
3. Open a video with a text subtitle track. Press **Control + Shift + A** or open Smart Caption from the Plugins menu.

You can also install from the repository URL `https://github.com/Ledyce-Lee/IINA-Smart-Caption` in IINA’s plugin settings.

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

### Set up optional services

- **Language models** — In preferences, configure a provider, its models and any required API key. Enable local endpoints manually if they require no key. Choose a model for translation, subtitle cleanup, chapter generation, summaries or transcript export.
- **Speech recognition** — For media without readable text subtitles, configure a local tool or an ASR provider such as Groq or Volcengine. Start transcription in Caption. The plugin loads the generated `.smart-caption.srt` alongside the media.
- **Agents** — Sign in to Codex, Claude Code or OpenCode first. Keep a player window open, detect the executable or enter its absolute path, load the model list, check the models you want and enable the agent. Codex requires [codex-acp](https://github.com/agentclientprotocol/codex-acp).
- **Local tools** — Install FFmpeg and ffprobe for media extraction, clip export and merging. Agent and chat extensions use `/usr/bin/python3`. Screenshot deduplication uses the Swift toolchain. Basic subtitle browsing requires none of these tools.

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
