#!/usr/bin/env python3
"""整理 AIFit 发布目录并生成 Tauri 更新清单 latest.json。

构建产物存在时，本脚本只负责复制/改名，不会触发构建：
- macOS DMG:   AIFit-<version>-mac-arm64.dmg
- 更新包:      AIFit-<version>-mac-arm64.app.tar.gz (+ .sig)
- Android APK: AIFit-<version>-android.apk
- 更新清单:    latest.json（供 Tauri updater 使用）
- 官网镜像:    mirror/（复制到 aifit.xiaoyunyuan.net/downloads/ 后即可发布）

更新包和 latest.json 优先指向官网镜像，避免 GitHub Release 资产 CDN
（release-assets.githubusercontent.com）在部分网络下无法下载。
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MIRROR_BASE = "https://aifit.xiaoyunyuan.net/downloads"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def read_version(root: Path = ROOT) -> str:
    pkg = json.loads((root / "package.json").read_text(encoding="utf-8"))
    return str(pkg["version"]).lstrip("v")


def copy_if_present(src: Path, dst: Path) -> bool:
    if not src.is_file():
        return False
    dst.parent.mkdir(parents=True, exist_ok=True)
    if src.resolve() != dst.resolve():
        shutil.copy2(src, dst)
    return True


def collect_artifacts(root: Path, dist: Path, version: str) -> dict[str, Path]:
    """把 Tauri/Gradle 构建目录里的产物整理到 dist 下，返回最终路径。"""
    out: dict[str, Path] = {}

    target_macos = root / "src-tauri" / "target" / "release" / "bundle" / "macos"
    target_dmg = root / "src-tauri" / "target" / "release" / "bundle" / "dmg"
    android_out = root / "android" / "app" / "build" / "outputs" / "apk" / "release"

    mac_map = [
        (target_macos / "AIFit.app.tar.gz", dist / f"AIFit-{version}-mac-arm64.app.tar.gz", "updater"),
        (target_macos / "AIFit.app.tar.gz.sig", dist / f"AIFit-{version}-mac-arm64.app.tar.gz.sig", "signature"),
        (target_dmg / f"AIFit_{version}_aarch64.dmg", dist / f"AIFit-{version}-mac-arm64.dmg", "dmg"),
        (android_out / "app-release.apk", dist / f"AIFit-{version}-android.apk", "apk"),
    ]
    # 只有整理当前 package.json 对应版本时，才从 workspace 构建目录取新产物；
    # 否则（例如测试旧版本清单）避免把其他版本的签名/安装包混进来。
    if version == read_version(root):
        for src, dst, key in mac_map:
            if copy_if_present(src, dst):
                out[key] = dst
            elif dst.is_file():
                out[key] = dst

    # 如果本次只构建了旧命名的 DMG，也把它整理成版本化文件名
    if "dmg" not in out:
        for candidate in sorted(target_dmg.glob("AIFit_*_aarch64.dmg")):
            dst = dist / f"AIFit-{version}-mac-arm64.dmg"
            if copy_if_present(candidate, dst):
                out["dmg"] = dst
                break

    # 兼容调用方已经手工放入 dist 的签名包
    for key, filename in (
        ("updater", f"AIFit-{version}-mac-arm64.app.tar.gz"),
        ("signature", f"AIFit-{version}-mac-arm64.app.tar.gz.sig"),
        ("apk", f"AIFit-{version}-android.apk"),
    ):
        if key not in out and (dist / filename).is_file():
            out[key] = dist / filename
    return out


def build_manifest(version: str, signature: str, updater: Path, notes: str = "",
                   pub_date: str | None = None) -> dict:
    version = str(version).lstrip("v")
    if not signature.strip():
        raise ValueError("更新签名文件为空")
    url = f"{MIRROR_BASE}/{updater.name}"
    return {
        "version": version,
        "notes": notes.strip() or f"AIFit v{version}",
        "pub_date": pub_date or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "platforms": {
            "darwin-aarch64": {
                "signature": signature.strip(),
                "url": url,
            }
        },
    }


def prepare(root: Path, dist: Path, version: str, notes: str = "") -> dict:
    artifacts = collect_artifacts(root, dist, version)
    updater = artifacts.get("updater")
    sig_path = artifacts.get("signature")
    if not updater or not sig_path:
        raise FileNotFoundError(
            "未找到 macOS 更新包和签名（AIFit-<version>-mac-arm64.app.tar.gz / .sig）。"
            "请先使用带 TAURI_SIGNING_PRIVATE_KEY 的桌面构建，再运行本脚本。"
        )
    signature = sig_path.read_text(encoding="utf-8").strip()
    manifest = build_manifest(version, signature, updater, notes)
    (dist / "latest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    checksum_lines = []
    for path in sorted(dist.iterdir()):
        if path.is_file() and path.name.startswith(f"AIFit-{version}-"):
            checksum_lines.append(f"{sha256_file(path)}  {path.name}")
    if checksum_lines:
        (dist / f"AIFit-{version}-SHA256SUMS.txt").write_text(
            "\n".join(checksum_lines) + "\n",
            encoding="utf-8",
        )
    mirror_dir = stage_mirror_dir(dist, version)
    manifest["_artifacts"] = {k: str(v) for k, v in artifacts.items()}
    manifest["_mirror_dir"] = str(mirror_dir)
    return manifest


def stage_mirror_dir(dist: Path, version: str) -> Path:
    """整理可直接复制到官网 downloads/ 目录的镜像文件。"""
    mirror = dist / "mirror"
    mirror.mkdir(parents=True, exist_ok=True)
    for path in sorted(dist.iterdir()):
        if not path.is_file():
            continue
        if path.name == "latest.json" or path.name.startswith(f"AIFit-{version}-"):
            shutil.copy2(path, mirror / path.name)
    return mirror


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="整理 AIFit Release 产物并生成 latest.json")
    parser.add_argument("--version", default="", help="版本号，默认读取 package.json")
    parser.add_argument("--dist", default=str(ROOT / "dist"), help="输出目录，默认 dist/")
    parser.add_argument("--notes", default="", help="更新说明，默认使用版本号文本")
    args = parser.parse_args(argv)

    version = args.version.lstrip("v") or read_version(ROOT)
    dist = Path(args.dist)
    dist.mkdir(parents=True, exist_ok=True)
    try:
        manifest = prepare(ROOT, dist, version, args.notes)
    except Exception as exc:
        print(f"错误：{exc}", file=sys.stderr)
        return 1

    print(f"已生成 {dist / 'latest.json'}")
    print(f"官网镜像目录：{manifest['_mirror_dir']}")
    print(f"版本：{manifest['version']}")
    for path in sorted(dist.iterdir()):
        if path.is_file() and (path.name == "latest.json" or path.name.startswith(f"AIFit-{version}-")):
            print(f"  - {path.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())