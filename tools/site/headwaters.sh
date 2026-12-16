#!/bin/bash
# Prepare the optional Photography entrance. The master stays in the Blender project.
# Usage: bash tools/site/headwaters.sh /path/to/HeadwatersII
set -eu
cd "$(dirname "$0")/../.."
project="${1:-$HOME/Desktop/HeadwatersII}"
out=static/headwaters
mkdir -p "$out"
temp="$(mktemp -d)"
ffmpeg -v error -i "$project/Headwaters.mp4" -i "$project/assets/Current.wav" \
  -map 0:v:0 -map 1:a:0 -vf 'scale=1920:1080:flags=lanczos' \
  -c:v libx264 -threads 8 -preset medium -crf 18 -maxrate 5800k -bufsize 9600k \
  -profile:v high -level 4.1 -g 60 -sc_threshold 0 -pix_fmt yuv420p \
  -colorspace bt709 -color_trc bt709 -color_primaries bt709 -c:a aac -b:a 160k \
  -movflags +faststart "$temp/flight.mp4"
mv "$temp/flight.mp4" "$out/flight.mp4"

# Keep the first and last exposures in register with the encoded movie.
ffmpeg -v error -y -i "$project/Bookends/camera/Reflex.png" -c:v libwebp -quality 93 "$out/reflex.webp"
ffmpeg -v error -y -i "$out/flight.mp4" -frames:v 1 -c:v libwebp -quality 91 "$out/finder.webp"
# Fuji, Sōunkyō, Hà Giang, Ninh Bình, Los Cuernos, the Torres and Perito Moreno.
i=0
for t in 2.3 9.7 17 23 31.5 38.8 59.96; do
  ffmpeg -v error -ss "$t" -i "$out/flight.mp4" -frames:v 1 -vf 'scale=768:432:flags=lanczos' "$temp/$i.png"
  i=$((i+1))
done
ffmpeg -v error -y -i "$temp/%d.png" -vf 'tile=4x2' -frames:v 1 -c:v libwebp -quality 89 "$out/prints.webp"
for i in 0 1 2 3 4 5 6; do unlink "$temp/$i.png"; done
rmdir "$temp"
