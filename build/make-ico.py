"""
把 build/icon-1024.png 打成 Windows 真正认的 .ico

关键点：Windows 只对 256x256 这一档支持 PNG 压缩的 RT_ICON，
16~128 必须是 BMP(DIB) 格式，否则资源管理器/任务栏会回退成通用 exe 图标。
"""

import struct
import sys
from pathlib import Path

from PIL import Image

HERE = Path(__file__).parent
MASTER = HERE / "icon-1024.png"
OUT = HERE / "icon.ico"

# 小尺寸用 DIB，256 用 PNG
DIB_SIZES = [16, 32, 48, 64, 128]
PNG_SIZES = [256]


def dib_payload(im: Image.Image) -> bytes:
    """32bpp BGRA + AND 掩码，行序自下而上"""
    w, h = im.size
    px = im.load()
    rows = []
    for y in range(h - 1, -1, -1):
        row = bytearray()
        for x in range(w):
            r, g, b, a = px[x, y]
            row += bytes((b, g, r, a))
        rows.append(bytes(row))
    xor = b"".join(rows)

    mask_stride = ((w + 31) // 32) * 4
    mask = b"\x00" * (mask_stride * h)

    bih = struct.pack(
        "<IiiHHIIiiII",
        40, w, h * 2, 1, 32, 0, len(xor) + len(mask), 0, 0, 0, 0
    )
    return bih + xor + mask


def png_payload(im: Image.Image) -> bytes:
    import io

    buf = io.BytesIO()
    im.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def main() -> int:
    if not MASTER.exists():
        print("缺少 icon-1024.png，先跑 make-icon.js")
        return 1

    master = Image.open(MASTER).convert("RGBA")

    entries = []
    for s in DIB_SIZES:
        entries.append((s, dib_payload(master.resize((s, s), Image.LANCZOS))))
    for s in PNG_SIZES:
        entries.append((s, png_payload(master.resize((s, s), Image.LANCZOS))))

    header = struct.pack("<HHH", 0, 1, len(entries))
    offset = 6 + 16 * len(entries)

    directory = b""
    blobs = b""
    for size, data in entries:
        dim = 0 if size >= 256 else size
        directory += struct.pack(
            "<BBBBHHII", dim, dim, 0, 0, 1, 32, len(data), offset
        )
        offset += len(data)
        blobs += data

    OUT.write_bytes(header + directory + blobs)

    print(f"icon.ico  {len(header + directory + blobs)} bytes")
    for size, data in entries:
        kind = "DIB" if size in DIB_SIZES else "PNG"
        print(f"  {size:>3}x{size:<3} {kind}  {len(data)} B")
    return 0


if __name__ == "__main__":
    sys.exit(main())
