# Ritar appikonen (röd bakgrund + pokéboll) i några storlekar.
import sys
from PIL import Image, ImageDraw
root = sys.argv[1]
S = 1024
im = Image.new("RGB", (S, S), "#dc0a2d")
d = ImageDraw.Draw(im)
c, r, w = S // 2, 360, 44
box = (c - r, c - r, c + r, c + r)
d.ellipse(box, fill="#1b1b1f")
d.pieslice((c - r + w, c - r + w, c + r - w, c + r - w), 180, 360, fill="#ff3b4e")
d.pieslice((c - r + w, c - r + w, c + r - w, c + r - w), 0, 180, fill="#ffffff")
d.rectangle((c - r, c - w // 2 - 6, c + r, c + w // 2 + 6), fill="#1b1b1f")
d.ellipse((c - 120, c - 120, c + 120, c + 120), fill="#1b1b1f")
d.ellipse((c - 74, c - 74, c + 74, c + 74), fill="#ffffff")
for name, size in [("icon-512.png", 512), ("icon-192.png", 192), ("apple-touch-icon.png", 180), ("favicon.png", 64)]:
    im.resize((size, size), Image.LANCZOS).save(f"{root}/{name}", optimize=True)
