#!/usr/bin/env python3
"""封面小工具：给成片抽帧 / 裁 16:9 + 4:3 封面（B 站草稿用）。

用法:
  python3 covers.py sheet <video> [-o out.jpg] [-n 16]      # 时间线缩略拼图（带秒数标签），用来挑封面时间点
  python3 covers.py make  <video> <time> [-o out_dir] [--y169 Y0] [--y43 Y0] [--crop-x X0,X1]
                                                        # 抽该秒一帧，裁出 <stem>_cover_16x9.jpg 与 <stem>_cover_4x3.jpg

规则:
  竖屏 (1080x1920): 16:9 = 1080x608、4:3 = 1080x810，默认居中，--y169/--y43 可上/下移窗口（保证头没被切）；
  横屏 (1920x1080): 16:9 = 整帧、4:3 = 居中裁 1440x1080；
  --crop-x X0,X1: 先横向裁掉左右黑边（有些竖版成片带 pillarbox，例如 789 宽有效画面）。
输出统一 resize 成 1280x720 / 960x720 JPEG q90（B 站推荐 16:9，4:3 为首页推荐）。
ffmpeg 自动找：FITCUT_FFMPEG 环境变量 → PATH → imageio_ffmpeg（anaconda torch 环境）。
"""
import os
import re
import subprocess
import sys
import tempfile

from PIL import Image, ImageDraw


def find_ffmpeg():
    cands = []
    if os.environ.get('FITCUT_FFMPEG'):
        cands.append(os.environ['FITCUT_FFMPEG'])
    cands += [
        '/opt/homebrew/bin/ffmpeg', '/usr/local/bin/ffmpeg',
    ]
    for c in cands:
        if c and os.path.exists(c) and os.access(c, os.X_OK):
            return c
    import shutil
    p = shutil.which('ffmpeg')
    if p:
        return p
    raise SystemExit('ffmpeg not found (set FITCUT_FFMPEG)')


def probe(ff, video):
    """返回 (duration_sec, (w,h))"""
    err = subprocess.run([ff, '-hide_banner', '-i', video], capture_output=True, text=True).stderr
    m = re.search(r'Duration: (\d+):(\d+):([\d.]+)', err)
    dur = int(m.group(1)) * 3600 + int(m.group(2)) * 60 + float(m.group(3)) if m else 0.0
    w = h = 0
    for line in err.splitlines():
        if 'Video:' in line:
            mm = re.search(r',\s*(\d{2,5})x(\d{2,5})[\s,\[]', line)
            if mm:
                w, h = int(mm.group(1)), int(mm.group(2))
                break
    return dur, (w, h)


def extract_frame(ff, video, t, out):
    cmd = [ff, '-y', '-hide_banner', '-loglevel', 'error', '-ss', '%.3f' % max(0, t), '-i', video, '-frames:v', '1', '-q:v', '2', out]
    subprocess.run(cmd, check=True)
    if not os.path.exists(out):
        raise SystemExit('ffmpeg failed to extract frame at %.2fs' % t)
    return out


def cmd_sheet(args):
    import argparse
    ap = argparse.ArgumentParser(prog='covers.py sheet')
    ap.add_argument('video')
    ap.add_argument('-o', '--out', default=None)
    ap.add_argument('-n', type=int, default=16)
    a = ap.parse_args(args)
    ff = find_ffmpeg()
    dur, (W, H) = probe(ff, a.video)
    n = a.n
    out = a.out or (os.path.splitext(a.video)[0] + '_sheet.jpg')
    tile_w = 270
    tile_h = int(round(tile_w * H / max(1, W)))
    cols = 4
    rows = (n + cols - 1) // cols
    sheet = Image.new('RGB', (cols * tile_w, rows * tile_h), (16, 16, 16))
    dr = ImageDraw.Draw(sheet)
    with tempfile.TemporaryDirectory() as td:
        for i in range(n):
            t = dur * (i + 0.0) / n
            p = os.path.join(td, '%02d.jpg' % i)
            subprocess.run([ff, '-y', '-hide_banner', '-loglevel', 'error', '-ss', '%.3f' % t, '-i', a.video,
                            '-frames:v', '1', '-vf', 'scale=%d:-1' % tile_w, '-q:v', '3', p], check=True)
            if not os.path.exists(p):
                continue
            im = Image.open(p).convert('RGB')
            x, y = (i % cols) * tile_w, (i // cols) * tile_h
            sheet.paste(im, (x, y))
            label = '%.1fs' % t
            dr.rectangle([x + 2, y + 2, x + 52, y + 16], fill=(0, 0, 0))
            dr.text((x + 5, y + 3), label, fill=(255, 255, 0))
    sheet.save(out, quality=85)
    print('sheet: %s  (dur %.1fs, %dx%d, step %.2fs)' % (out, dur, W, H, dur / n))


def cmd_make(args):
    import argparse
    ap = argparse.ArgumentParser(prog='covers.py make')
    ap.add_argument('video')
    ap.add_argument('time', type=float)
    ap.add_argument('-o', '--out-dir', default=None)
    ap.add_argument('--y169', type=int, default=None)
    ap.add_argument('--y43', type=int, default=None)
    ap.add_argument('--crop-x', default=None, help='X0,X1: 先裁掉左右黑边再按比例裁')
    a = ap.parse_args(args)
    ff = find_ffmpeg()
    _, (W, H) = probe(ff, a.video)
    out_dir = a.out_dir or os.path.dirname(os.path.abspath(a.video))
    os.makedirs(out_dir, exist_ok=True)
    stem = os.path.splitext(os.path.basename(a.video))[0]
    with tempfile.TemporaryDirectory() as td:
        raw = extract_frame(ff, a.video, a.time, os.path.join(td, 'raw.jpg'))
        im = Image.open(raw).convert('RGB')
    if a.crop_x:
        x0, x1 = [int(v) for v in a.crop_x.split(',')]
        im = im.crop((x0, 0, x1, im.height))
    w, h = im.size
    if w > h:  # 横屏
        c169 = im
        cw43 = int(round(h * 4 / 3))
        x0 = (w - cw43) // 2
        c43 = im.crop((x0, 0, x0 + cw43, h))
    else:      # 竖屏
        h169 = int(round(w * 9 / 16))
        h43 = int(round(w * 3 / 4))
        y169 = a.y169 if a.y169 is not None else (h - h169) // 2
        y43 = a.y43 if a.y43 is not None else (h - h43) // 2
        y169 = max(0, min(h - h169, y169))
        y43 = max(0, min(h - h43, y43))
        c169 = im.crop((0, y169, w, y169 + h169))
        c43 = im.crop((0, y43, w, y43 + h43))
    p169 = os.path.join(out_dir, stem + '_cover_16x9.jpg')
    p43 = os.path.join(out_dir, stem + '_cover_4x3.jpg')
    c169.resize((1280, 720), Image.LANCZOS).save(p169, quality=90)
    c43.resize((960, 720), Image.LANCZOS).save(p43, quality=90)
    print(p169)
    print(p43)


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ('sheet', 'make'):
        print(__doc__)
        sys.exit(1)
    if sys.argv[1] == 'sheet':
        cmd_sheet(sys.argv[2:])
    else:
        cmd_make(sys.argv[2:])


if __name__ == '__main__':
    main()