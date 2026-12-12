"""Bake the two White Mountains flight textures. The website fetches only local assets.

Run once in a separate Python environment. The normal site build uses the baked assets.
  python -m pip install numpy==2.5.5 rasterio==1.5.2 pyogrio==0.13.0 shapely==2.2.0 scipy==1.18.1
  python tools/site/white_mountains.py /tmp/white-mountains-sources

The cache holds ~1 GiB of verified public-domain USGS data. Sources:
  3DEP 1/3 arc-second, May 15, 2026, NAD83 degrees, NAVD88 metres
  https://data.usgs.gov/datacatalog/data/USGS%3A3a81321b-c153-416f-98b7-cc8e5f0e17c3
  National Hydrography Dataset high-resolution New Hampshire, December 2023
  https://www.usgs.gov/national-hydrography/national-hydrography-dataset
  https://www.usgs.gov/ngp-standards-and-specifications/national-hydrography-dataset-nhd-data-dictionary-feature-domains

Only the Outdoors flight uses this field. The small shared art-glass plate is separate.
"""

import argparse
import gzip
import hashlib
import math
from pathlib import Path
import struct
import subprocess

import numpy as np
import pyogrio.raw
import rasterio
from rasterio.features import rasterize
from rasterio.transform import from_bounds
from rasterio.warp import reproject, Resampling
from scipy import ndimage
import shapely


DATA = Path(__file__).resolve().parents[2] / "static/site/scene/data"
STAGED = "https://prd-tnm.s3.amazonaws.com/StagedProducts/"
SOURCES = {
    "Elevation/13/TIFF/historical/n45w072/USGS_13_n45w072_20260515.tif":
        "928cd28f9e8c5f5a2279bb1ee37db9cfc3c426fe9bfc7dc6d7927eb4805ce3d0",
    "Elevation/13/TIFF/historical/n44w072/USGS_13_n44w072_20260515.tif":
        "1a88925b95199b41bdbcbac4dcb9117c3de100dfee40f0df6ddfdbb36aaf55da",
    "Hydrography/NHD/State/GDB/NHD_H_New_Hampshire_State_GDB.zip":
        "68c90ef7b02416248718b97827e5c0864a0e097a4513fd6ad3f038444e222014",
}

# Match terrain-plan.js toMap() exactly. The GPU's first row is south.
LAT, LON = 44.215, -71.485
DX = 37 / (111.32 * math.cos(math.radians(LAT)))
DY = 37 / 110.57
BOUNDS = (LON - DX, LAT - DY, LON + DX, LAT + DY)


def source(cache, key):
    file = cache / Path(key).name
    if not file.exists():
        subprocess.run(["curl", "-fSL", "--retry", "3", "--remove-on-error",
                        "-o", file, STAGED + key], check=True)
    with file.open("rb") as fp:
        if hashlib.file_digest(fp, "sha256").hexdigest() != SOURCES[key]:
            raise ValueError(f"Unexpected source checksum for {file}")
    return file


def elevation(tiles, n, transform):
    # Both tiles extend past 44 degrees by six source pixels. The cell
    # straddling the boundary is covered fully by the tile holding its centre.
    heights = np.zeros((n, n), dtype=np.float32)
    split = round((LAT + DY - 44) * n / (2 * DY))
    for tile, start, stop in [(tiles[0], 0, split), (tiles[1], split, n)]:
        with rasterio.open(tile) as src:
            reproject(rasterio.band(src, 1), heights[start:stop],
                      dst_transform=transform * rasterio.Affine.translation(0, start),
                      dst_crs="EPSG:4269", dst_nodata=0, resampling=Resampling.average)
    if not (0 < heights.min() < 250 and 1880 < heights.max() < 1930):
        raise ValueError("Check tile order and coverage")
    return np.rint(heights).astype(np.int32)


def hydrography(archive):
    # Rasterize mapped water, including the wide rivers stored as polygons.
    # Strength is an artistic signal for the shader, based on the NHD mapping
    # scale and permanence. It isn't a measurement of stream discharge.
    lakes, streams = [], []
    for layer in ("NHDWaterbody", "NHDFlowline", "NHDArea"):
        meta, _, geom, columns = pyogrio.raw.read(
            f"/vsizip/{archive.resolve()}/{archive.stem}.gdb", layer=layer,
            bbox=BOUNDS, columns=["gnis_name", "ftype", "fcode", "visibilityfilter"],
            force_2d=True)
        for shape, row in zip(shapely.from_wkb(geom), zip(*columns)):
            props = dict(zip(meta["fields"], row))
            kind = props["ftype"]
            if layer == "NHDWaterbody" and kind == 390:
                lakes.append((shape, bool(props["gnis_name"])))
            elif kind == 460:
                if layer == "NHDArea":
                    strength = 255
                elif props["fcode"] != 46006:
                    strength = 88
                else:
                    scale = props["visibilityfilter"]
                    strength = 250 if scale >= 500000 else 173 if scale >= 100000 else 128
                streams.append((shape, strength))
    return lakes, sorted(streams, key=lambda item: item[1])


def river_signal(n, transform, streams):
    # A one-texel binary river shimmers and jumps between grid columns in
    # grazing views. Trace at 4x, broaden around the subpixel centreline,
    # then low-pass and integrate each texel. The peak cap keeps side
    # streams from turning into large rivers when several branches meet.
    fine = rasterize(streams, out_shape=(4*n, 4*n),
                     transform=transform * rasterio.Affine.scale(.25),
                     dtype="uint8", all_touched=True)
    y, x = np.ogrid[-3:4, -3:4]
    band = ndimage.maximum_filter(fine, footprint=x*x + y*y <= 10)
    limit = ndimage.maximum_filter(band.reshape(n, 4, n, 4).max(axis=(1, 3)), size=3)
    smooth = ndimage.gaussian_filter(band, sigma=2.8, output=np.float32)
    area = smooth.reshape(n, 4, n, 4).mean(axis=(1, 3))
    return np.minimum(limit, np.rint(area * 1.37)).astype("u1")


def water(heights, transform, lakes, streams):
    # Named tarns smaller than a grid cell still get their representative
    # point. Each lake shares a single surface height from the measured DEM.
    polygons = [(shape, i) for i, (shape, _) in enumerate(lakes, 1)]
    polygons.extend((shape.representative_point(), i)
                    for i, (shape, named) in enumerate(lakes, 1) if named)
    ids = rasterize(polygons, out_shape=heights.shape, transform=transform, dtype="uint16")
    wet = ids > 0
    level = np.zeros_like(heights, dtype="<u2")
    lake_ids, points = ids[wet], heights[wet]
    surfaces = np.zeros(len(lakes) + 1, dtype="<u2")
    for k in np.unique(lake_ids):
        surfaces[k] = round(float(np.median(points[lake_ids == k])))
    level[wet] = surfaces[lake_ids]
    # 3DEP reports the water surface. Give the shader a shallow optical bed
    # underneath, without cutting bowls into the mountains or moving shores.
    heights[wet] = level[wet].astype(np.int32) - 4
    # Continue the water plane to the bank for bilinear filtering, keeping
    # each dry neighbour above the plane even where the DEM slopes away.
    edge = np.pad(level, 1)
    rim = np.maximum.reduce([edge[j:j+len(level), i:i+len(level)]
                             for j in range(3) for i in range(3)])
    level[~wet] = np.minimum(heights[~wet] - 1, rim[~wet])
    flow = river_signal(len(heights), transform, streams)
    return level, flow


def bake(tiles, hydro, n):
    transform = from_bounds(*BOUNDS, n, n)
    heights = elevation(tiles, n, transform)
    level, flow = water(heights, transform, *hydro)
    # South-first. Store elevation residuals against the left and lower
    # neighbours. Zigzag moves small residuals into a single byte plane.
    h = heights[::-1]
    dx = np.diff(h, axis=1, prepend=0)
    d = np.diff(dx, axis=0, prepend=0)
    u = (d << 1) ^ (d >> 31)
    payload = b"".join((struct.pack("<4sI", b"WM01", n),
                        u.astype("u1").tobytes(), (u >> 8).astype("u1").tobytes(),
                        level[::-1].tobytes(), flow[::-1].tobytes()))
    encoded = gzip.compress(payload, compresslevel=9, mtime=0)
    file = DATA / f"whites-v1-{n}.bin"
    file.write_bytes(encoded)
    print(f"{file.name}  {len(encoded):,} bytes  {heights.min()}–{heights.max()} m  "
          f"{(level > heights).sum():,} lake cells")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("cache", type=Path, help="External directory for USGS downloads")
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    north, south, nhd = [source(args.cache, key) for key in SOURCES]
    hydro = hydrography(nhd)
    for n in (1536, 1024):
        bake([north, south], hydro, n)
