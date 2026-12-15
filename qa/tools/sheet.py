# Usage: python3 -I sheet.py out.png cols width img1 img2 ...
import sys
from PIL import Image, ImageDraw
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); files = sys.argv[4:]
ims = []
for f in files:
    im = Image.open(f).convert("RGB"); r = w / im.width; ims.append((f.split('/')[-1], im.resize((w, int(im.height * r)))))
h = max(i.height for _, i in ims) + 16
rows = (len(ims) + cols - 1) // cols
S = Image.new("RGB", (cols * w, rows * h), "white"); d = ImageDraw.Draw(S)
for k, (n, im) in enumerate(ims):
    x, y = (k % cols) * w, (k // cols) * h
    S.paste(im, (x, y + 16)); d.text((x + 4, y + 2), n, fill="red")
S.save(out)
