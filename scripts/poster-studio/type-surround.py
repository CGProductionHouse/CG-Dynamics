"""Read only: flag surrounding highlights/shadows near a tight line of type.
No rendering, source changes, OCR, automatic legibility verdict or delivery.
"""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image


def relative_luminance(rgb):
    def linear(channel):
        x = channel / 255
        return x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4
    return sum(linear(c) * w for c, w in zip(rgb, (.2126, .7152, .0722)))


def inspect_line(image, bounds, ink, ratio):
    # Use two narrow strips outside the ink. Locate distractions that cross
    # the baseline even if the rest of the line sits against a dark field.
    x, y, width, height = bounds
    band = max(1, height // 8)
    if width < 4 or height < 4 or x < 0 or x + width > image.width or y < band or y + height + band > image.height:
        raise ValueError('Supply the tight visible letter bounds plus room for both strips')
    target = relative_luminance(ink) + .05
    step = max(2, height // 4)
    findings = {}
    for label, start in [('above', y - band), ('below', y + height)]:
        runs = []
        for left in range(x, x + width, step):
            right = min(x + width, left + step)
            low = 0
            for col in range(left, right):
                for row in range(start, start + band):
                    rgb = image.getpixel((col, row))
                    if len(rgb) > 3 and rgb[3] != 255:
                        raise ValueError('Inspect an opaque sRGB export')
                    background = relative_luminance(rgb) + .05
                    low += max(target, background) / min(target, background) < ratio
            if low * 3 >= band * (right - left):
                if runs and runs[-1][1] == left:
                    runs[-1][1] = right
                else:
                    runs.append([left, right])
        findings[label] = runs
    return {'box': bounds, 'riskXRanges': findings, 'inspect': any(findings.values())}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('export', type=Path)
    parser.add_argument('--line', action='append', type=int, nargs=4, required=True, metavar=('X', 'Y', 'WIDTH', 'HEIGHT'))
    parser.add_argument('--ink', default='ffffff')
    parser.add_argument('--ratio', type=float, default=3.0)
    args = parser.parse_args()
    ink = bytes.fromhex(args.ink.lstrip('#'))
    if len(ink) != 3 or not 1 < args.ratio <= 21:
        parser.error('Use six hex digits and a contrast ratio above 1 and at most 21')
    with args.export.open('rb') as stream:
        fingerprint = hashlib.file_digest(stream, 'sha256').hexdigest()
        stream.seek(0)
        with Image.open(stream) as im:
            if im.mode not in ('RGB', 'RGBA') or im.getexif().get(274, 1) != 1:
                parser.error('Use an upright RGB or opaque RGBA sRGB proof')
            print(json.dumps({'sha256': fingerprint, 'size': im.size, 'ink': args.ink,
                              'ratio': args.ratio, 'status': 'visual_review_required',
                              'lines': [inspect_line(im, box, ink, args.ratio) for box in args.line]}))
