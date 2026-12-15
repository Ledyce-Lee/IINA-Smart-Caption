"""Persistent, structured Chat sessions. The CLI owns tools and permission enforcement."""

import json
import os
from pathlib import Path
import queue
import shutil
import signal
import subprocess
import sys
import threading
import time
import uuid


def command(config, env):
    path = config["path"]
    mode = config["approval"]
    model = config["model"]
    name = Path(path).name
    if not os.path.isabs(path):
        raise ValueError("请验证 CLI 路径。")
    if config["agent"] == "Codex" and name in ("codex", "codex-acp"):
        if name == "codex-acp":
            path = shutil.which("codex", path=env["PATH"])
        if not path or mode not in ("ask", "review"):
            raise ValueError("请检查 Codex CLI 和审批模式。")
        return [path, "app-server"]
    if config["agent"] == "Claude Code" and name == "claude":
        modes = {"ask": "manual", "edits": "acceptEdits", "auto": "auto", "plan": "plan"}
        args = [
            path,
            "-p",
            "--verbose",
            "--input-format",
            "stream-json",
            "--output-format",
            "stream-json",
            "--include-partial-messages",
            "--permission-mode",
            modes[mode],
            "--permission-prompt-tool",
            "stdio",
            "--model",
            model,
        ]
        for directory in config.get("additional", []):
            args.extend(["--add-dir", directory])
        if config.get("effort"):
            args += ["--effort", config["effort"]]
        return args
    if (
        config["agent"] == "OpenCode"
        and name in ("opencode", "opencode-cli")
        and mode in ("ask", "plan")
    ):
        return [path, "acp"]
    raise ValueError("请检查 Agent 路径和权限。")


class Session:
    def __init__(self, folder, config, proc):
        self.folder = folder
        self.config = config
        self.proc = proc
        self.events = queue.Queue(maxsize=512)
        self.seq = 0
        self.turn = None
        self.user = None
        self.extra = []
        self.answers = {}
        self.partial = ""
        self.pending = {}
        self.questions = {}
        self.parts = []
        self.cancel_requested = False
        self.agent = config["agent"]

    def emit(self, **event):
        print(json.dumps(event), file=sys.stderr, flush=True)

    def send(self, **data):
        self.proc.stdin.write((json.dumps(data) + "\n").encode())
        self.proc.stdin.flush()

    def rpc(self, method, **params):
        self.seq += 1
        self.pending[self.seq] = method
        self.send(jsonrpc="2.0", id=self.seq, method=method, params=params)

    def read_cli(self):
        try:
            for line in self.proc.stdout:
                if line.strip():
                    self.events.put(json.loads(line))
        finally:
            self.events.put(None)

    def start(self):
        if self.agent == "Claude Code":
            self.send(type="control_request", request_id="init", request={"subtype": "initialize"})
        elif self.agent == "Codex":
            self.rpc(
                "initialize",
                clientInfo={"name": "smart_caption", "version": "2.1.1"},
                capabilities={"experimentalApi": True},
            )
        else:
            self.rpc(
                "initialize",
                protocolVersion=1,
                clientCapabilities={},
                clientInfo={"name": "smart-caption", "version": "2.1.1"},
            )
        threading.Thread(target=self.read_cli, daemon=True).start()
        index = 0
        lease = self.folder / "live"
        while lease.exists() and time.time() - lease.stat().st_mtime < 20:
            packet = self.folder / ("in-" + str(index))
            if packet.exists():
                try:
                    data = json.loads(packet.read_bytes())
                except (UnicodeError, json.JSONDecodeError):
                    time.sleep(0.01)
                    continue
                packet.unlink()
                index += 1
                if "reply" in data:
                    self.reply(data)
                elif "extra" in data:
                    self.append(data["extra"])
                else:
                    self.begin(data)
            try:
                msg = self.events.get(timeout=0.04)
            except queue.Empty:
                continue
            if msg is None:
                raise ValueError("CLI 提前退出，请检查版本、登录状态和模型。")
            if self.agent == "Claude Code":
                self.claude(msg)
            elif "method" in msg:
                if "id" in msg:
                    self.ask(msg)
                else:
                    self.update(msg["method"], msg.get("params") or {})
            else:
                self.response(msg)

    def response(self, msg):
        method = self.pending.pop(msg.get("id"), None)
        result = msg.get("result") or {}
        c = self.config
        if msg.get("error"):
            if method == "turn/steer":
                text = self.steering.pop(msg["id"])
                if self.user:
                    self.extra.append(text)
                    self.emit(stage="追加内容已排队")
                else:
                    self.emit(late=text)
                return
            raise ValueError(str(msg["error"].get("message", method))[:800])
        if method == "initialize":
            if self.agent == "Codex":
                self.send(jsonrpc="2.0", method="initialized")
                self.rpc(
                    "thread/start",
                    cwd=self.config["cwd"],
                    model=c["model"],
                    approvalPolicy="on-request",
                    approvalsReviewer="auto_review" if c["approval"] == "review" else "user",
                    sandbox="workspace-write",
                    config={"sandbox_workspace_write": {"writable_roots": c["additional"]}},
                )
            else:
                self.capabilities = result.get("agentCapabilities", {}).get("promptCapabilities", {})
                self.rpc("session/new", cwd=self.config["cwd"], mcpServers=[])
        elif method == "thread/start":
            self.sid = result["thread"]["id"]
            self.steering = {}
            self.emit(ready=True)
        elif method == "turn/start":
            self.turn = result["turn"]["id"]
        elif method == "turn/steer":
            self.steering.pop(msg["id"], None)
            self.emit(stage="已追加到当前任务")
        elif method == "session/new":
            self.sid = result["sessionId"]
            self.settings = [
                ("mode", "plan" if c["approval"] == "plan" else "build"),
                ("model", c["model"]),
            ]
            self.applied = {}
            self.configure(result)
        elif method == "session/set_config_option":
            self.configure(result)
        elif method == "session/prompt":
            if result.get("stopReason") != "end_turn":
                raise ValueError("OpenCode 未完成当前任务。")
            self.finish()

    def configure(self, result):
        options = {item["id"]: item for item in result.get("configOptions", [])}
        for key, value in self.applied.items():
            if options.get(key, {}).get("currentValue") != value:
                raise ValueError("OpenCode 未确认所选配置：" + key)
        if self.settings:
            key, value = self.settings.pop(0)
        elif self.config.get("effort"):
            key = next(
                o["id"]
                for o in options.values()
                if o.get("category") == "thought_level" or o["id"] in ("reasoning_effort", "effort")
            )
            value = self.config.pop("effort")
        else:
            self.emit(ready=True)
            return
        self.applied[key] = value
        self.rpc("session/set_config_option", sessionId=self.sid, configId=key, value=value)

    def begin(self, data):
        self.user = data
        self.partial = ""
        self.answers = {}
        prompt = data["prompt"]
        if self.config.get("additional"):
            prompt[0]["text"] += "\n其他授权工作目录：" + json.dumps(self.config["additional"], ensure_ascii=False)
        if data.get("subtitle"):
            path = self.folder / ("subtitle-" + uuid.uuid4().hex + ".srt")
            path.write_text(data["subtitle"], encoding="utf-8")
            prompt[0]["text"] += "\n字幕临时副本（只读资料）：" + str(path)
        if self.agent == "Codex":
            items = [{"type": "text", "text": prompt[0]["text"]}]
            for part in prompt[1:]:
                items.append(
                    {"type": part["type"], "url": "data:" + part["mimeType"] + ";base64," + part["data"]}
                )
            self.rpc(
                "turn/start", threadId=self.sid, input=items, effort=self.config.get("effort") or None
            )
        elif self.agent == "Claude Code":
            content = [prompt[0]]
            for part in prompt[1:]:
                if part["type"] != "image":
                    raise ValueError("Claude Code 不支持此音频附件。")
                content.append(
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": part["mimeType"],
                            "data": part["data"],
                        },
                    }
                )
            self.send(type="user", message={"role": "user", "content": content}, parent_tool_use_id=None)
        else:
            if any(not self.capabilities.get(p["type"]) for p in prompt[1:]):
                raise ValueError("当前 OpenCode 不支持该附件。")
            self.rpc("session/prompt", sessionId=self.sid, prompt=prompt)

    def append(self, text):
        if self.agent == "Codex" and self.turn:
            self.rpc(
                "turn/steer",
                threadId=self.sid,
                expectedTurnId=self.turn,
                input=[{"type": "text", "text": text}],
            )
            self.steering[self.seq] = text
        elif self.user:
            self.extra.append(text)
            self.emit(stage="追加内容已排队")
        else:
            self.emit(late=text)

    def finish(self, answer=""):
        self.turn = None
        self.questions.clear()
        result = answer or "\n\n".join(self.answers.values()) or self.partial or "任务已结束。"
        if self.extra:
            self.parts.append(result)
            self.emit(part="\n\n".join(self.parts))
            text = "\n".join(self.extra)
            self.extra.clear()
            self.begin({"prompt": [{"type": "text", "text": text}]})
        else:
            self.emit(finish="\n\n".join(self.parts + [result]))
            self.parts.clear()
            self.user = None

    def ask(self, msg):
        method = msg.get("method", "claude")
        p = msg.get("params", msg.get("request", {}))
        choices = []
        questions = []
        detail = p
        if method in ("item/commandExecution/requestApproval", "item/fileChange/requestApproval"):
            choices = [
                v
                for v in p.get("availableDecisions") or ["accept", "decline"]
                if v in ("accept", "acceptForSession", "decline", "cancel")
            ]
        elif method == "item/permissions/requestApproval":
            choices = ["accept", "decline"]
        elif method == "item/tool/requestUserInput":
            questions = p["questions"]
        elif method == "session/request_permission":
            choices = [o["name"] for o in p["options"]]
            detail = p.get("toolCall")
        elif method == "claude" and p.get("subtype") == "can_use_tool":
            if p["tool_name"] == "AskUserQuestion":
                questions = p["input"]["questions"]
            else:
                choices = ["accept", "decline"]
        elif method == "claude":
            self.send(
                type="control_response",
                response={"subtype": "error", "request_id": msg["request_id"], "error": "Unsupported"},
            )
            return
        else:
            self.send(id=msg["id"], jsonrpc="2.0", error={"code": -32601, "message": "Unsupported"})
            return
        token = uuid.uuid4().hex
        self.questions[token] = (msg, choices, questions)
        self.emit(ask=token, detail=detail, choices=choices, questions=questions)

    def reply(self, data):
        entry = self.questions.pop(data["reply"], None)
        if not entry:
            return
        msg, choices, questions = entry
        method = msg.get("method", "claude")
        index = data.get("index", -1)
        choice = choices[index] if 0 <= index < len(choices) else "decline"
        answers = data.get("answers", [])
        if method == "claude":
            req = msg["request"]
            updated = req["input"].copy()
            if questions:
                updated["answers"] = {q["question"]: ", ".join(a) for q, a in zip(questions, answers)}
            response = {"behavior": "deny", "message": "用户拒绝了本次操作"}
            if choice == "accept" or (questions and len(answers) == len(questions)):
                response = {"behavior": "allow", "updatedInput": updated}
            self.send(
                type="control_response",
                response={"subtype": "success", "request_id": msg["request_id"], "response": response},
            )
            return
        if method == "session/request_permission":
            outcome = {"outcome": "cancelled"}
            if 0 <= index < len(choices):
                outcome = {
                    "outcome": "selected",
                    "optionId": msg["params"]["options"][index]["optionId"],
                }
            result = {"outcome": outcome}
        elif method == "item/permissions/requestApproval":
            result = {
                "scope": "turn",
                "permissions": msg["params"]["permissions"] if choice == "accept" else {},
            }
        elif questions:
            result = {"answers": {q["id"]: {"answers": a} for q, a in zip(questions, answers)}}
        else:
            if choice == "cancel":
                self.cancel_requested = True
            result = {"decision": choice}
        self.send(jsonrpc="2.0", id=msg["id"], result=result)

    def dismiss(self, request_id):
        for token, (request, _, _) in list(self.questions.items()):
            if request.get("id", request.get("request_id")) == request_id:
                self.questions.pop(token)
                self.emit(dismiss=token)

    def update(self, method, p):
        if method == "serverRequest/resolved":
            self.dismiss(p.get("requestId"))
        elif method == "turn/completed":
            turn = p["turn"]
            if turn["status"] == "interrupted" or self.cancel_requested:
                self.emit(cancelled=True)
                self.cancel_requested = False
                self.turn = self.user = None
                self.questions.clear()
                self.parts.clear()
                self.extra.clear()
                return
            if turn["status"] != "completed":
                raise ValueError((turn.get("error") or {}).get("message", "任务未完成。"))
            self.finish()
        elif method == "item/agentMessage/delta":
            self.emit(delta=p["delta"])
            self.partial += p["delta"]
        elif method in ("item/started", "item/completed"):
            item = p["item"]
            kind = item["type"]
            if kind == "agentMessage":
                if method == "item/completed":
                    self.answers[item["id"]] = item["text"]
                    if item.get("phase") == "final_answer":
                        self.answers = {item["id"]: item["text"]}
            elif kind not in ("reasoning", "userMessage", "plan"):
                self.emit(
                    tool=item["id"],
                    title=item.get("command") or item.get("tool") or kind,
                    detail=item,
                    status=item.get("status", method),
                )
        elif method == "session/update":
            u = p["update"]
            if u["sessionUpdate"] == "agent_message_chunk" and u["content"]["type"] == "text":
                self.partial += u["content"]["text"]
                self.emit(delta=u["content"]["text"])
            elif u["sessionUpdate"] in ("tool_call", "tool_call_update"):
                self.emit(tool=u["toolCallId"], title=u.get("title"), status=u.get("status"), detail=u)

    def claude(self, msg):
        kind = msg["type"]
        if kind == "control_response" and msg["response"]["request_id"] == "init":
            if msg["response"].get("subtype") == "error":
                raise ValueError("Claude Code 初始化失败。")
            models = msg["response"].get("response", {}).get("models", [])
            if models and not any(m.get("value") == self.config["model"] for m in models):
                raise ValueError("Claude Code 所选模型已失效，请重新读取模型。")
            self.emit(ready=True)
        elif kind == "control_cancel_request":
            self.dismiss(msg.get("request_id"))
        elif kind == "control_request":
            self.ask(msg)
        elif kind == "stream_event":
            delta = msg["event"].get("delta", {})
            if delta.get("type") == "text_delta":
                self.partial += delta["text"]
                self.emit(delta=delta["text"])
        elif kind in ("assistant", "user"):
            for part in msg["message"]["content"]:
                if isinstance(part, dict) and part.get("type") in ("tool_use", "tool_result"):
                    self.emit(
                        tool=part.get("tool_use_id") or part.get("id"),
                        title=part.get("name"),
                        status="执行中" if part["type"] == "tool_use" else "已返回",
                        detail=part,
                    )
        elif kind == "result":
            if msg.get("is_error"):
                raise ValueError(msg.get("result") or "Claude Code 执行失败。")
            self.finish(msg.get("result"))


def main(folder):
    cfg = json.loads((folder / "start").read_bytes())
    (folder / "start").unlink()
    roots = []
    for raw in [cfg["cwd"], *cfg.get("additional", [])]:
        path = Path(raw).expanduser()
        if not path.is_absolute() or ".." in path.parts:
            raise ValueError("工作目录需要绝对路径。")
        path = path.resolve(strict=True)
        if not path.is_dir() or path == Path("/") or not os.access(path, os.R_OK | os.W_OK | os.X_OK):
            raise ValueError("工作目录无效或不可读写：" + str(path))
        if path not in roots:
            roots.append(path)
    cwd = roots[0]
    cfg["additional"] = [str(path) for path in roots[1:]]
    env = os.environ.copy()
    env["PATH"] = os.pathsep.join(
        [
            os.path.dirname(cfg["path"]),
            str(Path.home() / ".local/bin"),
            str(Path.home() / ".opencode/bin"),
            "/opt/homebrew/bin",
            "/usr/local/bin",
            env.get("PATH", os.defpath),
        ]
    )
    env["PWD"] = str(cwd)
    proc = subprocess.Popen(
        command(cfg, env),
        cwd=cwd,
        env=env,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    try:
        cfg["cwd"] = str(cwd)
        session = Session(folder, cfg, proc)
        session.start()
    finally:
        proc.stdin.close()
        if proc.poll() is None:
            os.killpg(proc.pid, signal.SIGTERM)
            try:
                proc.wait(timeout=2)
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid, signal.SIGKILL)
                proc.wait()


if __name__ == "__main__":
    folder = Path(sys.argv[1]).resolve()
    if not folder.name.startswith("sc-agent-") or folder.stat().st_uid != os.getuid():
        sys.exit(1)
    try:
        main(folder)
    except Exception as exc:
        print(
            json.dumps({"error": str(exc) or "会话初始化失败，请检查 CLI 版本与配置。"}),
            file=sys.stderr,
            flush=True,
        )
    finally:
        for item in folder.iterdir():
            if item.name in ("start", "live") or item.name.startswith(("in-", "subtitle-")):
                item.unlink(missing_ok=True)
        folder.rmdir()
