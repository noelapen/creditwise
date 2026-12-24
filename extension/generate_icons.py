"""Generate crisp CreditWise editorial PNG icons (16, 48, 128) using pure stdlib."""
import math
import os
import struct
import zlib

os.makedirs("extension/icons", exist_ok=True)


def write_png(path, width, height, rgba_bytes):
    def chunk(ctype, data):
        c = ctype + data
        return struct.pack(">I", len(data)) + c + struct.pack(">I", zlib.crc32(c) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + rgba_bytes[y * width * 4 : (y + 1) * width * 4] for y in range(height))
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    with open(path, "wb") as f:
        f.write(png)


def make_icon(size):
    buf = bytearray(size * size * 4)
    # Deep forest green (#143126) rounded square with editorial lime (#C8F169) 'C' ring
    bg = (20, 49, 38, 255)
    lime = (200, 241, 105, 255)
    clear = (0, 0, 0, 0)
    cx = (size - 1) / 2.0
    cy = (size - 1) / 2.0
    corner_r = size * 0.24
    inner_half = size * 0.5 - corner_r

    outer_r = size * 0.30
    inner_r = size * 0.17

    for y in range(size):
        for x in range(size):
            # Rounded square SDF
            dx = abs(x - cx) - inner_half
            dy = abs(y - cy) - inner_half
            dist = math.hypot(max(dx, 0), max(dy, 0)) + min(max(dx, dy), 0) - corner_r
            idx = (y * size + x) * 4
            if dist > 0.6:
                buf[idx : idx + 4] = clear
                continue

            # Draw stylized 'C' arc in lime
            rx = x - cx
            ry = y - cy
            rad = math.hypot(rx, ry)
            angle = math.degrees(math.atan2(ry, rx))  # -180..180
            in_ring = inner_r <= rad <= outer_r
            in_gap = -38 <= angle <= 38
            if in_ring and not in_gap:
                buf[idx : idx + 4] = lime
            else:
                buf[idx : idx + 4] = bg

    write_png(f"extension/icons/icon{size}.png", size, size, bytes(buf))


for s in (16, 48, 128):
    make_icon(s)
print("Generated icons: 16, 48, 128")
