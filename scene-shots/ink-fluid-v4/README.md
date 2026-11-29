# Live ink verification

Recorded November 28, 2026. Local server at localhost:8100. No deployment or push.

[Desktop playback](desktop.mp4) · [Phone playback](phone.mp4) · [Desktop contact sheet](desktop-contact.jpg) · [Phone contact sheet](phone-contact.jpg)

The films include a forward pass, a fixed-scroll dance and reverse steering. The reverse section was recorded again after adding phase checkpoints, then joined to the forward recording at the settled board. The fluid uses elapsed visible time, so a reverse pass steers and reconstructs material rather than reversing the fluid simulation.

| Approximate film time | Review |
| --- | --- |
| 0–4 s | Finite viscous drops, impact cavities, downward plumes and crossing surface ripples |
| 4–7 s | Camera descent and takeover from the same prepared optical material |
| 7–10 s | Live fluid while scroll remains fixed |
| 10–13 s | Broad counterflows and fine curling dye boundaries |
| 13–19 s | Independent collection, vapor silhouettes, liquid fill and lacquer |
| 19–22 s | Perspective drain and board handoff |
| 22 s onward | Reverse steering and renewed live underwater material |

## Numerical checks

The actual compiled GPU solver is tested by `tools/site/ink_fluid_check.mjs`. In a two-second, 120-step swirl with sources, sinks and dissipation disabled, black mass changes −0.0291% and ivory +0.0193%. Densities remain nonnegative and finite. WebGL error is zero. [Raw results](numerical.json).

The isolated pressure reference test uses 400 sweeps and reduces RMS divergence by 99.9337%. That reference iteration count is separate from the production 24-sweep phone and 32-sweep desktop solve. The production solver uses a density continuity correction for its finite projection residual. The above mass result uses the production pressure setting.

## Browser and lifecycle checks

- 207 unit tests pass. Generated-page and page-structure checks pass. [Check output](checks.txt).
- Real scene tests at 1280×800 ×1 and 390×844 ×3 verify fixed-scroll animation, complete live takeover, direct seeks, reverse seeks and zero GL errors. The fixed-scroll images change substantially, beyond subpixel grain. [Desktop report](live-desktop.json) · [Phone report](live-phone.json).
- Native WKWebView, AppleWebKit 605.1.15, passes 14 forward, hold and reverse stages. All stay ready, including two three-second holds. No GL errors, warnings, shader errors or JavaScript exceptions. [WebKit report](webkit.json).
- Rapid loading resize starts three preparations and cancels two obsolete jobs. Context loss and restoration rebuild successfully. [Resize](resize.json) · [Context restoration](context.json).
- Paused motion, reduced motion and unavailable WebGL retain the static scene. With float rendering explicitly unavailable, the prepared baked transition stays ready and error-free. [Float fallback](float-fallback.json).
- The final board comparison at P 1.196 has mean channel difference 4.59/255 against the released board, below the existing limit of 12. [Handoff](handoff.txt).

## Performance

Hardware Chrome Metal, isolated runs with recording and other test previews closed. Two 12-second passes per viewport. These are desktop browser measurements, including an emulated phone viewport, not measurements on physical phone hardware. The existing resolution governor remains enabled.

| Run | Actual canvas | p90 in every progress interval | Frames over 20 ms |
| --- | --- | --- | --- |
| Baked-mist working-tree baseline, 1440×900 ×2 | 1817×1148 | 16.7–16.8 ms | 19 |
| Live fluid, desktop first pass | 2138×1350 | 16.7 ms | 4, each about 33 ms |
| Live fluid, desktop repeat | 2138×1350 | 16.7 ms | 0 |
| Live fluid, 390×844 ×3 first pass | 488×1055 | 16.7 ms | 0 |
| Live fluid, phone repeat | 488×1055 | 16.7 ms | 0 |

The first desktop pass does not pass the tool's stricter zero-hitch rule. All intervals meet its 17.5 ms p90 budget, and the repeat passes the zero-hitch rule. Raw logs preserve the actual resolution and every slow frame. [Before](performance-before.txt) · [Desktop after](performance-desktop.txt) · [Phone after](performance-phone.txt).

## Reproduce

```sh
node tools/site/serve.mjs --port 8100
node --test tools/site/tests/*.test.mjs
node tools/site/ink_fluid_check.mjs
node tools/site/ink_live_check.mjs --size 1280x800@1
node tools/site/ink_live_check.mjs --size 390x844@3
node tools/site/seam_perf.mjs --seam ink --size 1440x900 --dpr 2 --secs 12 --passes 2
node tools/site/seam_perf.mjs --seam ink --size 390x844 --dpr 3 --secs 12 --passes 2
python3 tools/site/build_pages.py --check
python3 tools/site/check_pages.py
```
