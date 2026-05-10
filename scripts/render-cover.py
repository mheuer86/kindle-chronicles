#!/usr/bin/env python3
import argparse
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


WIDTH = 1200
HEIGHT = 1600


def font(name, size):
    candidates = [
        Path("/System/Library/Fonts/Supplemental") / name,
        Path("/Library/Fonts") / name,
    ]
    for candidate in candidates:
        if candidate.exists():
            return ImageFont.truetype(str(candidate), size)
    return ImageFont.load_default()


GEORGIA = "Georgia.ttf"
GEORGIA_BOLD = "Georgia Bold.ttf"


def center_text(draw, xy, text, font_obj, fill, spacing=0):
    x, y = xy
    if spacing:
        widths = [draw.textlength(ch, font=font_obj) for ch in text]
        total = sum(widths) + spacing * max(0, len(text) - 1)
        cursor = x - total / 2
        for ch, width in zip(text, widths):
            draw.text((cursor, y), ch, font=font_obj, fill=fill)
            cursor += width + spacing
        return
    bbox = draw.textbbox((0, 0), text, font=font_obj)
    draw.text((x - (bbox[2] - bbox[0]) / 2, y), text, font=font_obj, fill=fill)


def draw_rule(draw, y):
    draw.line((245, y, 955, y), fill=(34, 34, 34), width=4)


def draw_background(draw):
    for y in range(HEIGHT):
        t = y / HEIGHT
        base = (
            round(247 * (1 - t) + 216 * t),
            round(243 * (1 - t) + 207 * t),
            round(232 * (1 - t) + 188 * t),
        )
        draw.line((0, y, WIDTH, y), fill=base)

    for offset in range(-HEIGHT, WIDTH, 48):
        x1 = offset
        y1 = 0
        x2 = offset + HEIGHT * math.tan(math.radians(14))
        y2 = HEIGHT
        draw.line((x1, y1, x2, y2), fill=(224, 218, 204), width=2)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", required=True)
    parser.add_argument("--title", required=True)
    parser.add_argument("--week", required=True)
    parser.add_argument("--issue", required=True)
    parser.add_argument("--topics", required=True)
    parser.add_argument("--articles", required=True)
    parser.add_argument("--minutes", required=True)
    args = parser.parse_args()

    image = Image.new("RGB", (WIDTH, HEIGHT), (247, 243, 232))
    draw = ImageDraw.Draw(image)
    draw_background(draw)

    draw.rectangle((86, 86, 1114, 1514), outline=(31, 31, 31), width=6)
    draw.rectangle((116, 116, 1084, 1484), outline=(120, 114, 103), width=2)

    center_text(draw, (600, 210), "KINDLE", font(GEORGIA_BOLD, 40), (34, 34, 34), spacing=8)
    center_text(draw, (600, 270), "CHRONICLES", font(GEORGIA_BOLD, 40), (34, 34, 34), spacing=8)

    draw_rule(draw, 380)
    center_text(draw, (600, 525), args.week, font(GEORGIA_BOLD, 116), (29, 27, 25))
    draw_rule(draw, 710)

    center_text(draw, (600, 815), args.topics, font(GEORGIA_BOLD, 34), (49, 45, 39))

    box = (210, 930, 990, 1190)
    draw.rectangle(box, fill=(255, 250, 240), outline=(180, 170, 154), width=2)
    center_text(draw, (600, 985), f"{args.articles} Articles", font(GEORGIA_BOLD, 44), (34, 34, 34))
    center_text(draw, (600, 1060), f"{args.minutes} Minutes", font(GEORGIA_BOLD, 44), (34, 34, 34))
    center_text(draw, (600, 1140), "A PERSONAL WEEKLY READER", font(GEORGIA_BOLD, 28), (95, 86, 74), spacing=5)

    center_text(draw, (600, 1380), "Collected from Readwise", font(GEORGIA, 30), (78, 71, 63))

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    image.save(out, format="PNG", optimize=True)


if __name__ == "__main__":
    main()
