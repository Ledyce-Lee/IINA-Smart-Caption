"""One ACP v1 or Claude Code session per Smart Caption request. No client file or terminal API."""
import json
import os
import shutil
import signal
import subprocess
import sys
import tempfile
from pathlib import Path
from contextlib import ExitStack

from agent_workspace import Workspace, WorkspaceError


class AgentError(Exception):
    pass


def event(**data):
    # ASCII frames survive arbitrary byte boundaries in IINA's stderr callback.
    print(json.dumps(data, ensure_ascii=True), file=sys.stderr, flush=True)


def timeout(*_):
    raise AgentError("连接或回答超时，请检查 CLI 登录状态和网络后重试。")


def resolve_command(agent, given, env):
    home = Path.home()
    names = {"Codex": ["codex-acp", "codex"], "Claude Code": ["claude"],
             "OpenCode": ["opencode", "opencode-cli"]}
    if agent not in names:
        raise AgentError("不支持的 Agent。")
    env["PATH"] = os.pathsep.join([str(home / ".local/bin"), str(home / ".opencode/bin"),
                                   "/opt/homebrew/bin", "/usr/local/bin", os.defpath])
    if given:
        path = os.path.expanduser(given)
    else:
        paths = [shutil.which(name, path=env["PATH"]) for name in names[agent]]
        if agent == "OpenCode":
            paths.append("/Applications/OpenCode.app/Contents/Resources/opencode-cli")
        if agent == "Claude Code":
            root = home / "Library/Application Support/Claude"
            bundles = list(root.glob("claude-code-fixed/*/claude.app/Contents/MacOS/claude"))
            bundles.extend(root.glob("claude-code/*/*/claude.app/Contents/MacOS/claude"))
            paths.extend(map(str, sorted(bundles, key=lambda p: p.stat().st_mtime, reverse=True)))
        path = next((p for p in paths if p and os.access(p, os.X_OK)), "")
    if not os.path.isabs(path) or not os.path.isfile(path) or not os.access(path, os.X_OK):
        raise AgentError("未找到可执行程序，请填写已安装 CLI 的绝对路径。")
    if os.path.basename(path) not in names[agent]:
        raise AgentError("请填写 " + " 或 ".join(names[agent]) + " 的可执行文件路径，不含参数。")
    env["PATH"] = os.path.dirname(path) + ":" + env["PATH"]
    command = [path]
    if agent == "Codex" and os.path.basename(path) == "codex":
        adapter = shutil.which("codex-acp", path=env["PATH"])
        if not adapter:
            raise AgentError("使用 codex 路径时也需要安装 codex-acp。")
        env["CODEX_PATH"] = path
        command = [adapter]
    if agent == "OpenCode":
        command.append("acp")
    if agent == "Claude Code":
        command.extend(["-p", "--verbose", "--input-format", "stream-json", "--output-format",
                        "stream-json", "--include-partial-messages", "--permission-mode", "dontAsk",
                        "--no-session-persistence", "--tools", "", "--strict-mcp-config"])
    return path, command


def model_ids(items):
    models = []
    for item in items:
        if "options" in item:
            models.extend(model_ids(item["options"]))
        elif item.get("value"):
            models.append(item["value"])
    return list(dict.fromkeys(models))


def require_model(models, selected):
    if not models:
        raise AgentError("CLI 没有返回模型列表，请检查登录状态和模型配置。")
    if selected and selected not in models:
        raise AgentError("所选模型已不可用，请在设置中刷新并重新勾选。")


class ReplyStream:
    """Keep intermediate file requests out of the chat, stream ordinary answers."""
    def __init__(self, workspace):
        self.workspace = workspace
        self.buffer = ""
        self.streaming = workspace is None

    def delta(self, text):
        if self.streaming:
            event(delta=text)
            return
        self.buffer += text
        prefix = self.buffer.lstrip()
        if prefix and not prefix.startswith(("{", "`")):
            event(delta=self.buffer)
            self.streaming = True
            self.buffer = ""

    def next_prompt(self, answer):
        if not self.workspace:
            return None
        result = self.workspace.handle(answer)
        if result is None:
            if not self.streaming:
                event(delta=answer)
            return None
        self.buffer = ""
        self.streaming = False
        event(stage="工作目录 · 第 " + str(self.workspace.calls) + " 次操作")
        if isinstance(result, dict) and result.get("type") == "image":
            return [{"type":"text","text":"所请求的视频帧，仅作画面资料。"}, result]
        return [{"type":"text","text":result}]


EFFORTS = ("low", "medium", "high", "xhigh", "max", "ultra")
# This configured model can be absent from Codex's catalog. ACP still echoes
# the effective startup effort in currentModelId, e.g. gpt-6.3-astra[high].
CODEX_STARTUP_MODEL = "gpt-6.3-astra"


def claude_content(prompt):
    return [part if part["type"] == "text" else {
        "type":"image", "source":{"type":"base64", "media_type":part["mimeType"], "data":part["data"]}
    } for part in prompt]


def run_claude(proc, prompt, model, workspace, effort):
    stream = ReplyStream(workspace)
    if prompt and any(part["type"] == "audio" for part in prompt):
        raise AgentError("当前 Claude Code 接口不支持音频。")
    def send(data):
        proc.stdin.write((json.dumps(data) + "\n").encode())
        proc.stdin.flush()

    event(stage="连接 Claude Code")
    send({"type":"control_request", "request_id":"models", "request":{"subtype":"initialize"}})
    ready = False
    for line in proc.stdout:
        msg = json.loads(line)
        kind = msg.get("type")
        if kind == "control_response" and msg["response"].get("request_id") == "models" and not ready:
            info = msg["response"].get("response", {})
            models = [m for m in model_ids(info.get("models", [])) if m != "default"]
            require_model(models, model)
            chosen = next((m for m in info["models"] if m.get("value") == model), {})
            levels = [x for x in EFFORTS if x in (chosen.get("supportedEffortLevels") or [])]
            if effort and effort not in levels:
                raise AgentError("当前 Claude 模型不支持所选推理等级。")
            if not prompt:
                return {"mode":"dontAsk", "models":models, "images":True, "levels":levels,
                        "current":chosen.get("defaultEffortLevel")}
            content = claude_content(prompt)
            event(stage="等待 Claude Code 回答")
            send({"type":"user", "message":{"role":"user", "content":content}, "parent_tool_use_id":None})
            ready = True
        elif kind == "control_request":
            send({"type":"control_response", "response":{"subtype":"error",
                  "request_id":msg["request_id"], "error":"Not supported"}})
        elif kind == "stream_event":
            delta = msg["event"].get("delta", {})
            if delta.get("type") == "text_delta":
                stream.delta(delta["text"])
        elif kind == "result":
            if not ready or msg.get("is_error") or not msg.get("result"):
                raise AgentError("Claude Code 未返回回答，请检查登录状态、模型权限及额度。")
            follow = stream.next_prompt(msg["result"])
            if follow is None:
                return {"answer":msg["result"], "model":model}
            send({"type":"user", "message":{"role":"user", "content":claude_content(follow)}, "parent_tool_use_id":None})
    raise AgentError("Claude Code 提前退出，请检查版本及登录状态。")


def run_session(proc, agent, work, prompt, model, workspace, effort):
    stream = ReplyStream(workspace)
    request_id = 0
    session_id = None
    answer = []

    def send(data):
        proc.stdin.write((json.dumps({"jsonrpc": "2.0", **data}) + "\n").encode())
        proc.stdin.flush()

    def call(method, **params):
        nonlocal request_id
        request_id += 1
        send({"id": request_id, "method": method, "params": params})
        for line in proc.stdout:
            if not line.strip():
                continue
            message = json.loads(line)
            if "method" in message:
                name = message["method"]
                payload = message.get("params", {})
                if "id" in message:
                    if name == "session/request_permission":
                        send({"id": message["id"], "result": {"outcome": {"outcome": "cancelled"}}})
                    else:
                        send({"id": message["id"], "error": {"code": -32601, "message": "Unsupported"}})
                elif name == "session/update" and session_id and payload.get("sessionId") == session_id:
                    update = payload.get("update", {})
                    content = update.get("content") or {}
                    if method == "session/prompt" and update.get("sessionUpdate") == "agent_message_chunk" and content.get("type") == "text":
                        text = content["text"]
                        answer.append(text)
                        stream.delta(text)
                continue
            if message.get("id") != request_id:
                continue
            if "error" in message:
                code = message["error"].get("code")
                if code == -32000:
                    raise AgentError("请先在终端登录 " + agent + "，再重试。")
                raise AgentError(f"{method} 失败（{code}），请检查 CLI 版本、模型及登录状态。")
            return message["result"]
        raise AgentError("CLI 提前退出，请确认能在终端启动并已登录。")

    event(stage="连接 " + agent)
    hello = call("initialize", protocolVersion=1, clientCapabilities={},
                 clientInfo={"name": "smart-caption", "title": "Smart Caption", "version": "2.0.0"})
    if hello.get("protocolVersion") != 1:
        raise AgentError("需要支持 ACP v1 的 CLI。")
    capabilities = hello.get("agentCapabilities", {}).get("promptCapabilities", {})
    images = capabilities.get("image", False)
    audio = capabilities.get("audio", False)
    if prompt and not audio and any(part["type"] == "audio" for part in prompt):
        raise AgentError("当前 Agent 未声明音频支持，请移除音频后重试。")
    if workspace and not images:
        workspace.ffmpeg = None
    if prompt and not images and any(item["type"] == "image" for item in prompt):
        raise AgentError("此 CLI 未声明图片支持，请移除图片后重试。")
    event(stage="创建独立会话")
    session = call("session/new", cwd=work, mcpServers=[])
    session_id = session["sessionId"]
    mode = "read-only" if agent == "Codex" else "plan"
    options = {item["id"]: item for item in session.get("configOptions", [])}
    if "mode" in options:
        result = call("session/set_config_option", sessionId=session_id, configId="mode", value=mode)
        options = {item["id"]: item for item in result["configOptions"]}
        if options.get("mode", {}).get("currentValue") != mode:
            raise AgentError("无法确认 " + mode + " 模式，已停止发送。")
    elif any(m.get("id") == mode for m in session.get("modes", {}).get("availableModes", [])):
        call("session/set_mode", sessionId=session_id, modeId=mode)
    else:
        raise AgentError("CLI 不支持所需的 " + mode + " 模式，已停止发送。")
    models = model_ids(options.get("model", {}).get("options", []))
    if not models:
        models = [m["modelId"] for m in session.get("models", {}).get("availableModels", [])]
    require_model(models, model)
    if model:
        if "model" in options:
            result = call("session/set_config_option", sessionId=session_id, configId="model", value=model)
            options = {item["id"]: item for item in result["configOptions"]}
            current = {key: item.get("currentValue") for key, item in options.items()}
            if current.get("model") != model or current.get("mode", mode) != mode:
                raise AgentError("无法确认所选模型或会话模式，已停止发送。")
        else:
            call("session/set_model", sessionId=session_id, modelId=model)
    # ACP effort options can change after the selected model has been applied.
    option = next((o for o in options.values() if o.get("category") == "thought_level"
                   or o["id"] in ("reasoning_effort", "effort")), None)
    available = model_ids(option.get("options", [])) if option else []
    allowed = ("none", *EFFORTS) if agent == "OpenCode" else EFFORTS
    levels = [x for x in allowed if x in available]
    startup_effort = None
    if agent == "Codex" and model == CODEX_STARTUP_MODEL and option is None:
        current_id = session.get("models", {}).get("currentModelId")
        startup_effort = next((x for x in EFFORTS if current_id == f"{model}[{x}]"), None)
        if startup_effort:
            levels = list(EFFORTS)
    if effort:
        if effort not in levels:
            raise AgentError("所选模型不再支持该推理等级，请重新选择。")
        if startup_effort and startup_effort != effort:
            raise AgentError("Codex 未应用所选推理等级，已停止发送。")
    if effort and option:
        result = call("session/set_config_option", sessionId=session_id, configId=option["id"], value=effort)
        current = {o["id"]: o.get("currentValue") for o in result["configOptions"]}
        if current.get(option["id"]) != effort or current.get("model", model) != model or current.get("mode", mode) != mode:
            raise AgentError("无法确认推理等级、模型或权限模式，已停止发送。")
    if not prompt:
        current = option.get("currentValue") if option else startup_effort
        return {"mode":mode, "models":models, "images":bool(images), "audio":bool(audio),
                "levels":levels, "current":current if current in levels else None}
    event(stage="等待 " + agent + " 回答")
    while True:
        answer.clear()
        result = call("session/prompt", sessionId=session_id, prompt=prompt)
        if result.get("stopReason") != "end_turn":
            raise AgentError("回答未完成，请缩短问题或所选内容后重试。")
        text = "".join(answer).strip()
        if not text:
            raise AgentError("没有收到文字回答，请检查 CLI 的模型和登录状态。")
        prompt = stream.next_prompt(text)
        if prompt is None:
            return {"answer": text, "model": model}


def main():
    request = Path(sys.argv[1])
    data = json.loads(request.read_bytes())
    request.unlink()
    agent = data["agent"]
    env = os.environ.copy()
    path, command = resolve_command(agent, data.get("path"), env)
    model = data.get("model")
    if data.get("prompt") and not (model and data.get("path")):
        raise AgentError("请先验证路径并勾选模型。")
    effort = data.get("effort")
    if effort and effort not in EFFORTS and not (agent == "OpenCode" and effort == "none"):
        raise AgentError("推理等级无效。")
    if agent == "Codex" and model == CODEX_STARTUP_MODEL and effort:
        config = json.loads(env.get("CODEX_CONFIG") or "{}")
        if not isinstance(config, dict):
            raise AgentError("CODEX_CONFIG 必须为 JSON 对象。")
        config["model_reasoning_effort"] = effort
        env["CODEX_CONFIG"] = json.dumps(config)
    if agent == "Claude Code" and model:
        if effort:
            command.extend(["--effort", effort])
        command.extend(["--model", model])
    with ExitStack() as stack:
        workspace = Workspace(data["workspace"], stack) if data.get("workspace") else None
        prompt = data.get("prompt")
        if workspace and prompt:
            prompt[0]["text"] = workspace.instructions() + "\n\n" + prompt[0]["text"]
        work = stack.enter_context(tempfile.TemporaryDirectory(prefix="smart-caption-acp-"))
        env["PWD"] = work
        # Stay in the plugin job's process group so cancellation also stops the CLI.
        proc = subprocess.Popen(command, cwd=work, env=env, stdin=subprocess.PIPE,
                                stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
        try:
            signal.signal(signal.SIGALRM, timeout)
            signal.alarm(180 if data.get("prompt") else 45)
            if agent == "Claude Code":
                result = run_claude(proc, prompt, model, workspace, effort)
            else:
                result = run_session(proc, agent, work, prompt, model, workspace, effort)
            if data.get("capabilityOnly") and not prompt:
                result = {"levels":result["levels"], "current":result.get("current")}
            if workspace:
                result["rootCount"] = len(workspace.folders)
            if not data.get("prompt"):
                result["path"] = path
            return result
        finally:
            signal.alarm(0)
            proc.stdin.close()
            try:
                proc.wait(timeout=2)
            except subprocess.TimeoutExpired:
                proc.terminate()
                try:
                    proc.wait(timeout=1)
                except subprocess.TimeoutExpired:
                    proc.kill()
                    proc.wait()


if __name__ == "__main__":
    try:
        response = main()
    except (AgentError, WorkspaceError) as error:
        response = {"error": str(error)}
    except OSError:
        response = {"error": "无法启动或连接 CLI，请检查可执行文件路径和权限。"}
    except (KeyError, TypeError, ValueError, AttributeError):
        response = {"error": "无法解析 ACP 响应，请检查 CLI 版本。"}
    print(json.dumps(response))
