#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка веб-версии «Топливо» для экрана «Домой» (iPhone/iPad).

Запуск из корня репозитория:
    py pwa/build_pwa.py        (Windows)
    python3 pwa/build_pwa.py   (Linux/CI)

Берёт текущие исходники (index.html, styles.css, js/*.js, version.txt) и
собирает статический сайт в docs/ios/. Android-исходники не изменяются.
Готовую папку docs/ios коммитят в main — GitHub Pages отдаёт её по адресу
https://nurvad.github.io/fuel-log-apk/ios/.

Зависимостей нет (только стандартная библиотека Python 3).
"""
import hashlib
import json
import re
import shutil
import struct
import sys
import zlib
from pathlib import Path

PWA_DIR = Path(__file__).resolve().parent
ROOT = PWA_DIR.parent
OUT = ROOT / "docs" / "ios"

PWA_CSP = (
    "default-src 'none'; "
    "script-src 'self' 'unsafe-inline'; "
    "style-src 'self' 'unsafe-inline'; "
    "img-src 'self' data: blob:; "
    "font-src 'self'; "
    "connect-src 'self'; "
    "manifest-src 'self'; "
    "worker-src 'self'; "
    "base-uri 'none'; form-action 'none'; object-src 'none'"
)

ICON_BG = (0x0F, 0x14, 0x10)   # как icon_background в gen.py
ICON_FG = (0xF0, 0xA9, 0x2A)   # как ic_launcher_foreground в gen.py
# Буква «Т» в viewport 108×108 из ic_launcher_foreground.xml.
T_RECTS = ((32.0, 38.0, 76.0, 49.0), (48.5, 49.0, 59.5, 76.0))

HEAD_EXTRA = """\
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Топливо">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="format-detection" content="telephone=no">
<meta name="theme-color" media="(prefers-color-scheme: light)" content="#e9ebe4">
<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#0d100d">"""


def read_text(path):
    return Path(path).read_text(encoding="utf-8")


def write_text(path, text):
    if text.startswith("\ufeff"):
        raise SystemExit("BOM в тексте: " + str(path))
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(text)


def scaled_rects(scale):
    cx = cy = 54.0
    out = []
    for x0, y0, x1, y1 in T_RECTS:
        out.append((
            cx + (x0 - cx) * scale, cy + (y0 - cy) * scale,
            cx + (x1 - cx) * scale, cy + (y1 - cy) * scale,
        ))
    return out


def make_icon(size, scale):
    """PNG без прозрачности: фон + буква «Т» (точное покрытие пикселя)."""
    rects = scaled_rects(scale)
    unit = 108.0 / size
    xs = []
    ys = []
    for x0, y0, x1, y1 in rects:
        xs.append([
            max(0.0, min((i + 1) * unit, x1) - max(i * unit, x0)) / unit
            for i in range(size)
        ])
        ys.append([
            max(0.0, min((j + 1) * unit, y1) - max(j * unit, y0)) / unit
            for j in range(size)
        ])
    rows = []
    for j in range(size):
        ycov = [ys[k][j] for k in range(len(rects))]
        row = bytearray()
        for i in range(size):
            cov = 0.0
            for k in range(len(rects)):
                cov += xs[k][i] * ycov[k]
            if cov > 1.0:
                cov = 1.0
            row.append(int(round(ICON_BG[0] + (ICON_FG[0] - ICON_BG[0]) * cov)))
            row.append(int(round(ICON_BG[1] + (ICON_FG[1] - ICON_BG[1]) * cov)))
            row.append(int(round(ICON_BG[2] + (ICON_FG[2] - ICON_BG[2]) * cov)))
        rows.append(bytes(row))
    raw = b"".join(b"\x00" + r for r in rows)

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data +
                struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    return (b"\x89PNG\r\n\x1a\n" +
            chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)) +
            chunk(b"IDAT", zlib.compress(raw, 9)) +
            chunk(b"IEND", b""))


def replace_once(html, old, new):
    n = html.count(old)
    if n != 1:
        raise SystemExit("Ожидалась 1 вставка %r, найдено %d — проверьте index.html" % (old[:70], n))
    return html.replace(old, new, 1)


def build_index():
    html = read_text(ROOT / "index.html")
    if html.startswith("\ufeff"):
        raise SystemExit("index.html содержит BOM")

    html = replace_once(html, '<html lang="ru">', '<html lang="ru" class="pwa">')
    html = replace_once(
        html,
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    )
    csp = re.compile(r'<meta http-equiv="Content-Security-Policy" content="[^"]*">')
    if len(csp.findall(html)) != 1:
        raise SystemExit("CSP-мета в index.html не найдена или их несколько")
    html = csp.sub(
        '<meta http-equiv="Content-Security-Policy" content="%s">' % PWA_CSP,
        html, count=1,
    )
    html = replace_once(
        html,
        '<meta name="color-scheme" content="light dark">',
        '<meta name="color-scheme" content="light dark">\n' + HEAD_EXTRA,
    )
    html = replace_once(
        html,
        '<link rel="icon" href="data:,">',
        '<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">\n'
        '<link rel="apple-touch-icon" href="icons/apple-touch-icon.png">\n'
        '<link rel="manifest" href="manifest.webmanifest">',
    )
    html = replace_once(
        html,
        '<link rel="stylesheet" href="styles.css?v=2.3.9">',
        '<link rel="stylesheet" href="styles.css?v=2.3.9">\n<link rel="stylesheet" href="pwa.css">',
    )
    html = replace_once(
        html,
        '<script src="js/store.js?v=2.3.9"></script>',
        '<script src="js/store.js?v=2.3.9"></script>\n<script src="js/store-pwa.js"></script>',
    )
    html = replace_once(
        html,
        '<script src="js/notify.js?v=2.3.9"></script>',
        '<script src="js/notify.js?v=2.3.9"></script>\n<script src="js/pwa.js"></script>',
    )

    policy = read_text(PWA_DIR / "policy.html").strip()
    pat = re.compile(
        r'(<dialog class="dialog" id="privacyDialog"[\s\S]*?)<div class="policy">[\s\S]*?</div>'
    )
    if len(pat.findall(html)) != 1:
        raise SystemExit("Не найден блок политики в #privacyDialog")
    html = pat.sub(lambda m: m.group(1) + policy, html, count=1)
    return html


def read_version():
    ver = read_text(ROOT / "version.txt").splitlines()[0].strip()
    cfg = read_text(ROOT / "js" / "config.js")
    m = re.search(r'FL\.APP_VERSION\s*=\s*"([^"]+)"', cfg)
    if not m:
        raise SystemExit("FL.APP_VERSION не найдена в js/config.js")
    if m.group(1) != ver:
        raise SystemExit(
            "Версия не совпадает: version.txt=%s, config.js=%s" % (ver, m.group(1))
        )
    return ver


def main():
    version = read_version()

    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "js").mkdir(parents=True)
    (OUT / "icons").mkdir()

    write_text(OUT / "index.html", build_index())
    shutil.copyfile(ROOT / "styles.css", OUT / "styles.css")
    write_text(OUT / "pwa.css", read_text(PWA_DIR / "pwa.css"))

    for src in sorted((ROOT / "js").glob("*.js")):
        shutil.copyfile(src, OUT / "js" / src.name)
    write_text(OUT / "js" / "store-pwa.js", read_text(PWA_DIR / "store-pwa.js"))
    write_text(OUT / "js" / "pwa.js", read_text(PWA_DIR / "pwa.js"))

    write_text(OUT / "manifest.webmanifest", read_text(PWA_DIR / "manifest.webmanifest"))

    icons = {
        "icon-192.png": (192, 1.10),
        "icon-512.png": (512, 1.10),
        "icon-maskable-512.png": (512, 0.80),
        "apple-touch-icon.png": (180, 1.10),
    }
    for name, (size, scale) in icons.items():
        (OUT / "icons" / name).write_bytes(make_icon(size, scale))

    rels = []
    for p in sorted(OUT.rglob("*")):
        if p.is_file():
            rel = p.relative_to(OUT).as_posix()
            if rel != "sw.js":
                rels.append(rel)

    h = hashlib.sha1()
    for rel in rels:
        h.update(rel.encode("utf-8"))
        h.update(b"\x00")
        h.update((OUT / rel).read_bytes())
    build_id = "%s-%s" % (version, h.hexdigest()[:10])

    cache_files = ["./"] + [r for r in rels if r != "index.html"]
    sw = read_text(PWA_DIR / "sw.js")
    if sw.count("__BUILD__") != 1 or sw.count("__FILES__") != 1:
        raise SystemExit("В pwa/sw.js ожидались плейсхолдеры __BUILD__ и __FILES__")
    sw = sw.replace("__BUILD__", build_id)
    sw = sw.replace("__FILES__", json.dumps(cache_files, ensure_ascii=False, indent=2))
    write_text(OUT / "sw.js", sw)

    total = sum(p.stat().st_size for p in OUT.rglob("*") if p.is_file())
    print("Собрано: %s" % OUT)
    print("Версия: %s, сборка: %s" % (version, build_id))
    print("Файлов: %d, размер: %.1f КБ" % (len(rels) + 1, total / 1024.0))
    print("Кэш service worker: %d адресов" % len(cache_files))
    print("URL после публикации: https://nurvad.github.io/fuel-log-apk/ios/")


if __name__ == "__main__":
    main()
