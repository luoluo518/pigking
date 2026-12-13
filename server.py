#!/usr/bin/env python3
"""
lxf ♥ zx 情侣网站轻量双人联机服务端（Python 标准库零依赖）
功能：
1. 托管静态网页（index.html / css / js / assets）
2. 持久化保存聊天消息、戳一戳/想你次数、共享时光轴/心愿单/悄悄话到 data/store.json
3. 通过 SSE (/api/events) 实时把消息、戳一戳和爱心雨推送给另一台电脑或手机
"""

import json
import os
import queue
import socket
import threading
import time
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
STORE_FILE = DATA_DIR / "store.json"
HOST = os.environ.get("HOST", "0.0.0.0")
PORT = int(os.environ.get("PORT", "8080"))

DEFAULT_STORE = {
    "messages": [
        {
            "id": "msg-welcome-1",
            "type": "text",
            "sender": "lxf",
            "senderName": "老猪 · lxf",
            "text": "小猪，欢迎来到我们的专属秘密聊天小窗！发的消息都会保存在网站里，随时打开就能看到和回复～",
            "time": "置顶欢迎",
            "ts": 0,
        }
    ],
    "stats": {"pokes": 0, "hearts": 0},
    "shared": {},
}

store_lock = threading.Lock()
subscribers_lock = threading.Lock()
subscribers = set()


def load_store():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if not STORE_FILE.exists():
        save_store(DEFAULT_STORE)
        return json.loads(json.dumps(DEFAULT_STORE))
    try:
        with STORE_FILE.open("r", encoding="utf-8") as f:
            data = json.load(f)
        data.setdefault("messages", [])
        data.setdefault("stats", {"pokes": 0, "hearts": 0})
        data.setdefault("shared", {})
        return data
    except Exception:
        return json.loads(json.dumps(DEFAULT_STORE))


def save_store(data):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp_file = DATA_DIR / "store.json.tmp"
    with tmp_file.open("w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp_file, STORE_FILE)


store_data = load_store()


def broadcast(payload):
    raw = f"data: {json.dumps(payload, ensure_ascii=False)}\n\n".encode("utf-8")
    dead = []
    with subscribers_lock:
        for q in list(subscribers):
            try:
                q.put_nowait(raw)
            except Exception:
                dead.append(q)
        for q in dead:
            subscribers.discard(q)


def get_online_count():
    with subscribers_lock:
        return len(subscribers)


def detect_lan_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:
        return "127.0.0.1"


class LoveHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def log_message(self, fmt, *args):
        # 精简终端日志
        print(f"[{time.strftime('%H:%M:%S')}] {self.address_string()} - {fmt % args}")

    def send_json(self, obj, status=HTTPStatus.OK):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def read_json_body(self):
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 2 * 1024 * 1024:
            return None
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        path = urlparse(self.path).path

        # 保护后端脚本和数据文件不被直接下载
        if path.startswith("/data/") or path in ("/server.py", "/start.bat"):
            self.send_error(HTTPStatus.FORBIDDEN, "Forbidden")
            return

        if path == "/api/ping":
            self.send_json({"ok": True, "mode": "server", "onlineCount": max(1, get_online_count())})
            return

        if path == "/api/data":
            with store_lock:
                snapshot = {
                    "messages": store_data["messages"][-300:],
                    "stats": store_data["stats"],
                    "shared": store_data["shared"],
                }
            self.send_json(snapshot)
            return

        if path == "/api/events":
            self.handle_sse()
            return

        super().do_GET()

    def do_POST(self):
        path = urlparse(self.path).path

        if path == "/api/chat":
            try:
                msg = self.read_json_body()
                if not isinstance(msg, dict) or not msg.get("text"):
                    self.send_json({"ok": False, "error": "invalid payload"}, HTTPStatus.BAD_REQUEST)
                    return

                clean_msg = {
                    "id": str(msg.get("id") or f"m-{int(time.time()*1000)}"),
                    "type": str(msg.get("type") or "text"),
                    "sender": "zx" if msg.get("sender") == "zx" else "lxf",
                    "senderName": str(msg.get("senderName") or ""),
                    "text": str(msg.get("text"))[:400],
                    "time": str(msg.get("time") or time.strftime("%m/%d %H:%M")),
                    "ts": int(msg.get("ts") or time.time() * 1000),
                }

                with store_lock:
                    existing_ids = {m.get("id") for m in store_data["messages"]}
                    if clean_msg["id"] not in existing_ids:
                        store_data["messages"].append(clean_msg)
                        if len(store_data["messages"]) > 500:
                            store_data["messages"] = store_data["messages"][-500:]
                        if clean_msg["type"] == "poke":
                            store_data["stats"]["pokes"] = store_data["stats"].get("pokes", 0) + 1
                        elif clean_msg["type"] == "heart":
                            store_data["stats"]["hearts"] = store_data["stats"].get("hearts", 0) + 1
                        save_store(store_data)
                    current_stats = dict(store_data["stats"])

                broadcast({"kind": "chat", "msg": clean_msg, "stats": current_stats})
                self.send_json({"ok": True, "msg": clean_msg, "stats": current_stats})
            except Exception as e:
                self.send_json({"ok": False, "error": str(e)}, HTTPStatus.BAD_REQUEST)
            return

        if path == "/api/shared":
            try:
                patch = self.read_json_body()
                if not isinstance(patch, dict):
                    self.send_json({"ok": False, "error": "invalid payload"}, HTTPStatus.BAD_REQUEST)
                    return
                allowed = ("startDate", "timeline", "wishes", "notes")
                with store_lock:
                    for key in allowed:
                        if key in patch:
                            store_data["shared"][key] = patch[key]
                    save_store(store_data)
                    shared_copy = dict(store_data["shared"])

                broadcast({"kind": "shared", "shared": shared_copy})
                self.send_json({"ok": True, "shared": shared_copy})
            except Exception as e:
                self.send_json({"ok": False, "error": str(e)}, HTTPStatus.BAD_REQUEST)
            return

        self.send_error(HTTPStatus.NOT_FOUND, "Not Found")

    def handle_sse(self):
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", "text/event-stream; charset=utf-8")
        self.send_header("Cache-Control", "no-cache")
        self.send_header("Connection", "keep-alive")
        self.end_headers()

        q = queue.Queue(maxsize=100)
        with subscribers_lock:
            subscribers.add(q)
            count = len(subscribers)

        broadcast({"kind": "presence", "onlineCount": count})

        try:
            while True:
                try:
                    chunk = q.get(timeout=20)
                    self.wfile.write(chunk)
                    self.wfile.flush()
                except queue.Empty:
                    self.wfile.write(b": keep-alive\n\n")
                    self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError, OSError):
            pass
        finally:
            with subscribers_lock:
                subscribers.discard(q)
                remain = len(subscribers)
            broadcast({"kind": "presence", "onlineCount": remain})


def main():
    lan_ip = detect_lan_ip()
    server = ThreadingHTTPServer((HOST, PORT), LoveHandler)
    print("=" * 56)
    print("  💖 lxf ♥ zx 浪漫情侣网站 · 双人联机服务已启动！")
    print("=" * 56)
    print(f"  本机访问地址：  http://localhost:{PORT}")
    print(f"  另一台电脑/手机（同一 Wi-Fi）：http://{lan_ip}:{PORT}")
    print(f"  数据保存位置：  {STORE_FILE}")
    print("  按 Ctrl + C 可停止服务")
    print("=" * 56)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已温柔关闭，所有甜蜜记录都已妥善保存 ♥")
        server.server_close()


if __name__ == "__main__":
    main()
