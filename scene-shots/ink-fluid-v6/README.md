# One material from mist to chess

Recorded November 29, 2026, on localhost:8100.

[Desktop film](desktop.mp4) · [Narrow desktop film](narrow.mp4) · [Phone film](phone.mp4) · [Slow formation detail](formation-detail.mp4)

[Desktop contact sheet](desktop-contact.jpg) · [Narrow contact sheet](narrow-contact.jpg) · [Phone contact sheet](phone-contact.jpg) · [Formation contact sheet](formation-contact.jpg)

## What changed

Mist and liquid now inhabit one six-layer desktop / four-layer phone carrier. Their pigment, attached coordinates and optical depth persist while a local material fraction gradually changes scattering into wet response. The forty-sample frozen-carrier check reports zero alpha change and zero support mismatches across the entire phase change.

Each of the 32 pieces receives actual pigment into its own bounded object-space cavity. Internal branches swell through conservative wetting, meet, gain optical thickness and develop the final surface from local density and wet age. Empty regions remain transparent. The early volume scatters softly; a resolved cohesive front gains wet normals. A compact optical kernel removes cell-scale lighting facets without changing the mass ledger.

The gathering and entry maps share the same projected branches. Intake searches available depth on that same camera ray, including rear cavities. Supplied pieces withdraw both maps together, leaving access to unfinished pieces behind them. Capacity-limited accepted mass is removed from the free ink; rejected pigment stays in the water. Flight waits for measured filling and curing.

The hold is twenty percent longer than the preceding 7.225 version: 8.67. The opening and perspective drain retain their scroll landmarks. Visible-time flow continues when scrolling stops. Reverse scrolling steers the live field; discontinuous seeks reconstruct the carrier and occupied volumes together from the prepared reference. It is a reduced layered graphics model with artistic collection, rather than a full three-dimensional molecular or fluid simulation.

## Film timing

All three full films use the same progress script and reach arrival with all 32 volumes completed, no delayed flights and zero GL errors at every sampled stage. Their stage reports are [desktop](desktop-states.json), [narrow](narrow-states.json) and [phone](phone-states.json).

| Time | Review |
| --- | --- |
| 0–6 s | Finite viscous drops, surface impacts and the camera moving underwater |
| 6–10 s | Descending smoky plumes and a held underwater view |
| 10–18 s | Gradual liquefaction and continuing flow at fixed scroll |
| 18–30 s | Independent receiving volumes, coalescence, curing and flight |
| 30–34 s | Perspective drain, tile texture and arrival |
| 34–40.5 s | Reverse steering into the mist |

## Numerical and material checks

- All 215 unit tests pass. [Results](tests.txt).
- Forty frozen material phases preserve alpha and support exactly; the largest adjacent normalized color step is 0.00325. [Phase results](phase.json).
- In the two-second layered source-free test, black mass changes −0.0285% and ivory −0.0279%; all values remain finite. Separated depth lobes remain separated. [Transport results](numerical.json).
- All 32 production cavities accept pigment. Maximum capture-transaction error is 0.0906%; maximum stopped-supply mass drift over two seconds is 0.1231%. Exhausted cavities accept no further pigment. [Occupancy results](occupancy.json).
- Unsupplied cavities draw no body at any tested progress. Stopping supply stops growth. One-sided supply leaves unsupplied regions empty. All six ranks, in both colors, match the resting shader exactly when fully supplied and cured. Fractional packed-cache reconstruction has zero error in the fixture. [Sculpture results](sculpture/report.json).
- Gathering and intake coverage agree for all six ranks at three filling states. Supplied receivers withdraw both maps. [Sculpture results](sculpture/report.json).
- The last transition frame has all 32 completed volumes and zero delayed flights. Its board differs from the released animated game by a mean 5.07/255, below the existing limit of 12. [Handoff](handoff.txt), [arrival states](handoff/states.json).

## Performance

These are rAF frame intervals on the local Apple Silicon machine, using hardware Chrome through ANGLE/Metal. The phone viewport is emulated on that machine, not measured on a physical phone. The preceding v5 evidence on the same machine reports desktop p90 16.7–16.8 ms and phone p90 16.7 ms.

| Check | Frames | Highest stretch p90 | Budget | Completed volumes |
| --- | ---: | ---: | ---: | --- |
| Desktop 1440×900 @2, two passes | 1,439 | 16.7 ms | 17.5 ms | 32/32 each pass |
| Phone 390×844 @3, two passes | 1,440 | 16.7 ms | 17.5 ms | 32/32 each pass |
| Desktop, CPU throttled 4× | 719 | 16.7 ms | 20 ms | 32/32 |
| Software renderer selecting CSS | 237 | 16.7 ms | 33.4 ms | Finished static board |

There are two isolated 33.3 ms frames across the 3,598 hardware/throttled samples: one during the camera descent and one during the drain. The p90 budgets pass; the harness's additional zero-frames-over-20-ms criterion flags those frames.

[Desktop timing](performance-desktop.txt) · [Phone timing](performance-phone.txt) · [Throttled timing](performance-cpu.txt) · [Fallback timing](performance-fallback.json) · [v5 comparison](../ink-fluid-v5/README.md)

Simulation storage is 22.22 MiB at the measured desktop geometry and 6.77 MiB at the phone geometry. The worst square desktop allocation, including the temporary source bands, is 31.95 MiB. The shared lighting cache is a separate render allocation, capped at 12 MiB desktop / 2 MiB phone; existing scene color/depth targets and prepared optical atlases retain their separate budgets. Prelighting is shared by the free carrier and forming pieces. Worker preparation, incremental uploads, cancellation and bounded caches remain in use.

## Browser and lifecycle checks

Chrome passes loading, first entry, stationary motion, direct and reverse seeks with zero GL errors or JavaScript exceptions. Native WKWebView passes sixteen forward, held, collection and reverse stages with zero GL errors, shader warnings or exceptions. Context loss/restoration and interrupted preparation pass; the resize fixture cancels two obsolete jobs before the third completes. Paused motion, reduced motion and unavailable WebGL show the finished static board. The unavailable-float path also passes first entry, collection, arrival and reverse seeks.

[Desktop lifecycle](live-desktop/report.json) · [Phone lifecycle](live-phone/report.json) · [WebKit](webkit.json) · [Context restoration](context/report.json) · [Interrupted preparation](resize/report.json) · [Float fallback](float-fallback.json) · [No WebGL](no-gl/report.json) · [Paused](paused/report.json) · [Reduced motion](reduced/report.json) · [Generated pages](pages.txt)

## Reproduce

```sh
node tools/site/serve.mjs --port 8100
node --test tools/site/tests/*.test.mjs
node tools/site/ink_phase_check.mjs
node tools/site/ink_fluid_check.mjs
node tools/site/ink_occupancy_check.mjs
node tools/site/ink_piece_check.mjs
node tools/site/ink_fallback_check.mjs
node tools/site/ink_live_check.mjs --size 1280x800@1
node tools/site/ink_live_check.mjs --size 390x844@3
node tools/site/seam_perf.mjs --seam ink --size 1440x900 --dpr 2 --secs 12 --passes 2
node tools/site/seam_perf.mjs --seam ink --size 390x844 --dpr 3 --secs 12 --passes 2
node tools/site/handoff_check.mjs --out scene-shots/ink-fluid-v6/handoff
python3 tools/site/build_pages.py --check
python3 tools/site/check_pages.py
```

The shared recording script is:

```sh
TASK_INK_FILM='scroll .04 .54 6; scroll .54 .65 2; rest .65 2; scroll .65 .775 6; rest .775 2; scroll .775 .86 5; scroll .86 1.04 7; scroll 1.04 1.20 4; scroll 1.19 .64 5; rest .64 1.5'
node tools/site/ink_film.mjs --size 1440x900@2 --name desktop --out scene-shots/ink-fluid-v6 --script "$TASK_INK_FILM"
node tools/site/ink_film.mjs --size 1024x768@2 --name narrow --out scene-shots/ink-fluid-v6 --script "$TASK_INK_FILM"
node tools/site/ink_film.mjs --size 390x844@3 --name phone --out scene-shots/ink-fluid-v6 --script "$TASK_INK_FILM"
```

[WebKitProbe.swift](WebKitProbe.swift) records the native-engine compatibility stages. It uses AppKit and WebKit on macOS and writes to `/tmp/ink-v6-webkit`.
