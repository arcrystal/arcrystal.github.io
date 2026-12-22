"""The Outdoors tile, from the flight's south-first USGS elevation grid."""

import gzip
import math
from functools import cache
from itertools import accumulate
from pathlib import Path


def _profiles():
    """Look southwest at Washington from above the Great Gulf."""
    n = 1024
    dem = Path(__file__).resolve().parents[2] / 'static/site/scene/data/whites-v1-1024.bin'
    with gzip.open(dem) as source:
        if source.read(8) != b'WM01' + n.to_bytes(4, 'little'):
            raise ValueError(f'Unexpected elevation grid in {dem}')
        lo, hi = source.read(n * n), source.read(n * n)

    # Same map as terrain-plan.js. Place the summit near the middle, with
    # the north end of the Presidential Range running off to the right.
    east = 37 + (-71.30338 + 71.485) * 111.32 * math.cos(math.radians(44.215))
    north = 37 + (44.27051 - 44.215) * 110.57
    c, s = math.cos(-.57), math.sin(-.57)
    rows = range(24, -8, -1)
    points = {}
    for row in rows:
        depth = row * .36
        for i in range(81):
            side = (i - 41) * .22
            x = int((east + side * s + depth * c) * n / 74)
            y = int((north + side * c - depth * s) * n / 74)
            points.setdefault(y, []).append((row, i, x))

    # The WM01 asset stores zigzag deltas against two neighbours. Integrate
    # up the columns first. Only the rows containing plot samples need the
    # second pass, and the water and flow planes never need decoding.
    sections = {row: [0.] * 81 for row in rows}
    delta = [0] * n
    for y in range(max(points) + 1):
        for x, k in enumerate(range(y * n, (y + 1) * n)):
            u = lo[k] | (hi[k] << 8)
            delta[x] += (u >> 1) ^ -(u & 1)
        if y in points:
            metres = list(accumulate(delta))
            for row, i, x in points[y]:
                sections[row][i] = 134.5 + row * 2.46 - metres[x] * .065

    # Soften sub-grid ravines before drawing the much coarser mesh.
    def smooth(line):
        padded = [line[0], *line, line[-1]]
        return [(a + 2 * b + c) / 4 for a, b, c in zip(padded, line, padded[2:])]

    strips = [smooth(line) for line in sections.values()]
    return zip(rows, zip(*(smooth(col) for col in zip(*strips))))


@cache
def range_plot():
    """Draw the wireframe inside the 180 × 120 plot, front to back."""

    # Cut the mesh at the horizon left by the nearer strips. Keep SVG
    # coordinates in quarter units for a compact, subpixel registration.
    def unit(i, y):
        return f'{round(9 * i)} {round(4 * y)}'

    mesh, cross = [], []
    horizon = [120.] * 81
    last = None
    for row, profile in _profiles():
        run = False
        for i in range(1, len(profile)):
            a, b = profile[i - 1], profile[i]
            da, db = a - horizon[i - 1], b - horizon[i]
            if min(da, db) < 0:
                if max(da, db) >= 0:
                    t = da / (da - db)
                    edge = unit(i - 1 + t, a + (b - a) * t)
                if not run:
                    mesh.append('M' + (unit(i - 1, a) if da < 0 else edge))
                mesh.append(' ' + (unit(i, b) if db < 0 else edge))
            run = db < 0

        # Cross-wires advance one column per strip. A wire emerging
        # from behind a ridge starts exactly at the nearer profile.
        if last:
            for i in range(row % 3, 80, 3):
                a, b = profile[i], last[i + 1]
                if a < horizon[i]:
                    visible = horizon[i] - a
                    t = visible / (visible + b - horizon[i + 1])
                    cross.append('M' + unit(i, a) + ' ' + unit(i + t, a + (b - a) * t))
        last = profile
        horizon = [min(a, b) for a, b in zip(horizon, profile)]
    crest = 'M' + ' '.join(unit(i, h) for i, h in enumerate(horizon))
    return ('<g transform="scale(.25)" fill="none" stroke-linejoin="round">'
            f'<path stroke="var(--plot-mesh)" stroke-width="1.8" opacity=".72" d="{"".join(cross)}"/>'
            f'<path stroke="var(--plot-mesh)" stroke-width="2.5" d="{"".join(mesh)}"/>'
            f'<path class="plot-trace" stroke="var(--plot-neon)" stroke-width="5.5" d="{crest}"/>'
            '</g>')
