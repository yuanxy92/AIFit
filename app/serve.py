#!/usr/bin/env python3
"""训练台本地服务：静态页面 + AI 请求转发 + GitHub 同步代理。

用法：
    python3 serve.py            # 默认 http://localhost:8787
    PORT=9000 python3 serve.py  # 换端口
同一 Wi-Fi 下用手机访问 http://<本机 IP>:8787 即可。
"""
from __future__ import annotations

import json
import os
import socket
import sys
import threading
import webbrowser
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib import error as urlerror
from urllib import request as urlrequest

ROOT = os.path.dirname(os.path.abspath(__file__))
PORT = int(os.environ.get("PORT", "8787"))


GITHUB_API = os.environ.get("GITHUB_API", "https://api.github.com")


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    # ---------- GitHub 代理 ----------
    def do_GET(self):  # noqa: N802
        path, _, query = self.path.partition("?")
        if path.startswith("/gh/"):
            self._gh("GET", path[3:] + (("?" + query) if query else ""), None)
            return
        return super().do_GET()

    def do_PUT(self):  # noqa: N802
        if self.path.split("?")[0] != "/gh":
            self.send_error(404, "not found")
            return
        self._gh_request()

    def _gh_request(self):
        try:
            length = int(self.headers.get("Content-Length") or 0)
            payload = json.loads(self.rfile.read(length) or b"{}")
        except Exception as exc:  # noqa: BLE001
            self._send_json(400, {"error": {"message": f"请求体不是 JSON：{exc}"}})
            return
        method = str(payload.get("method", "GET")).upper()
        path = str(payload.get("path", ""))
        if not path.startswith("/"):
            self._send_json(400, {"error": {"message": "path 必须以 / 开头，例如 /repos/owner/repo/contents/x.json"}})
            return
        self._gh(method, path, payload.get("body"))

    def _gh(self, method: str, path: str, body):
        target = GITHUB_API + path
        data = None if body is None else json.dumps(body).encode("utf-8")
        req = urlrequest.Request(target, data=data, method=method)
        req.add_header("Accept", "application/vnd.github+json")
        req.add_header("X-GitHub-Api-Version", "2022-11-28")
        req.add_header("User-Agent", "crossfit-train-app")
        if data is not None:
            req.add_header("Content-Type", "application/json")
        auth = self.headers.get("Authorization")
        if auth:
            req.add_header("Authorization", auth)
        try:
            with urlrequest.urlopen(req, timeout=60) as resp:
                raw = resp.read()
                status = resp.status
                ctype = resp.headers.get("Content-Type", "application/json")
        except urlerror.HTTPError as exc:
            raw = exc.read()
            status = exc.code
            ctype = "application/json"
        except Exception as exc:  # noqa: BLE001
            self._send_json(502, {"error": {"message": f"GitHub 请求失败：{exc}"}})
            return
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(raw)

    def end_headers(self):
        path = self.path.split("?")[0]
        if not path.startswith("/gh") and (path.startswith("/js/") or path in ("/index.html", "/", "/styles.css", "/sw.js", "/seed.js")):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_POST(self):  # noqa: N802
        if self.path.split("?")[0] == "/gh":
            self._gh_request()
            return
        if self.path.split("?")[0] != "/proxy":
            self.send_error(404, "not found")
            return
        try:
            length = int(self.headers.get("Content-Length") or 0)
            payload = json.loads(self.rfile.read(length) or b"{}")
        except Exception as exc:  # noqa: BLE001
            self._send_json(400, {"error": {"message": f"请求体不是 JSON：{exc}"}})
            return

        target = str(payload.get("url", ""))
        body = payload.get("body", {})
        if not target.startswith(("https://", "http://")):
            self._send_json(400, {"error": {"message": "只允许 https/http 的转发目标"}})
            return

        data = json.dumps(body).encode("utf-8")
        req = urlrequest.Request(target, data=data, method="POST")
        req.add_header("Content-Type", "application/json")
        auth = self.headers.get("Authorization")
        if auth:
            req.add_header("Authorization", auth)

        try:
            with urlrequest.urlopen(req, timeout=180) as resp:
                raw = resp.read()
                status = resp.status
                ctype = resp.headers.get("Content-Type", "application/json")
        except urlerror.HTTPError as exc:
            raw = exc.read()
            status = exc.code
            ctype = "application/json"
        except Exception as exc:  # noqa: BLE001
            self._send_json(502, {"error": {"message": f"转发失败：{exc}"}})
            return

        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Access-Control-Allow-Origin", "*")
        self.end_headers()
        self.wfile.write(raw)

    def do_OPTIONS(self):  # noqa: N802
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "authorization, content-type")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, PUT, OPTIONS")
        self.end_headers()

    def _send_json(self, status: int, obj):
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, fmt, *args):  # 安静一点
        line = str(args[0]) if args else ""
        if "/proxy" in line:
            sys.stderr.write("  · AI 转发 %s\n" % (line,))
        elif "/gh" in line:
            sys.stderr.write("  · GitHub 同步 %s\n" % (line,))


def lan_ip() -> str:
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except Exception:  # noqa: BLE001
        return "127.0.0.1"


def main():
    if not os.path.exists(os.path.join(ROOT, "index.html")):
        sys.exit("找不到 index.html，请在 app 目录里运行这个脚本。")
    server = ThreadingHTTPServer(("0.0.0.0", PORT), Handler)
    url = f"http://localhost:{PORT}/index.html"
    print("训练台已启动")
    print(f"  本机：{url}")
    print(f"  手机（同一 Wi-Fi）：http://{lan_ip()}:{PORT}/index.html")
    print("  按 Ctrl+C 停止\n")
    threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()