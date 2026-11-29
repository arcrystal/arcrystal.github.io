# Smoke, liquid and sculpted ink

Recorded November 29, 2026, on localhost:8100. No deployment or push.

[Desktop film](desktop.mp4) · [Phone film](phone.mp4) · [Formation close-up](formation-detail.mp4) · [Desktop contact sheet](desktop-contact.jpg) · [Phone contact sheet](phone-contact.jpg)

The smoky, depth-layered columns linger before the liquid takeover at P .635–.725. Their light continues from soft scattering into wet folds through P .775. Two wandering counter-rotating dipoles, plume jets and intermittent cross currents keep the transported black and ivory dye moving at fixed scroll. The 7.225 hold adds room for smoke and individual filling while retaining the perspective rise, drain and release at P 1.2.

The liquid collects into all 32 actual sculptures. A guide drawn with each piece's production ray and distance field drives color-selective contour attraction and inward flow through its medial structure. The first film and free current share the same concentration, lighting and underwater color transform. Photographic carriers stay out of live collection. Local fronts from three landmarks control filling and curing. Absorbed dye accumulates on the receiving structure, so its wet coating survives as the water clears.

| Approximate time | Review |
| --- | --- |
| 0–3 s | Finite viscous drops, ripples and descending plumes |
| 3–8 s | Tall smoky columns, misting skirts and hanging tendrils |
| 8–12 s | Gradual liquefaction into the live field |
| 12–14 s | Liquid circulation while scroll remains fixed |
| 14–25 s | Individual collection, retained pigment, local filling and lacquer |
| 25–28 s | Settlement and perspective drain |
| 28–33 s | Reverse steering into the smoke |

## Pixel and material checks

`tools/site/ink_piece_check.mjs` draws the production models and shaders on the GPU.

- All six ranks have zero contour mismatches between the full collector, initial wet film and fully cured piece in the test fixture.
- The fully cured material is identical with live dye enabled or disabled.
- Initial film color differs from the free fluid by at most 0.000296 mean per normalized channel, about 0.076 on a 0–255 scale.
- Increasing incident pigment increases coating opacity monotonically.
- A setting fixture contains 1,407 partially set pixels and 3,024 still-unset pixels. Opacity changes locally through the structure.
- Moving an incident concentration entirely into the retained coat produces zero rendered difference in the retention fixture.

[Raw sculpture results](sculpture.json).

## Fluid checks

`tools/site/ink_fluid_check.mjs` checks the real compiled GPU passes. In the existing two-second swirl test with no sources, sinks or dissipation, black mass changes −0.0291% and ivory +0.0193%. Densities remain finite and nonnegative. The separate 400-sweep pressure reference reduces RMS divergence by 99.9337%; production uses 24 phone and 32 desktop sweeps.

In the anatomical attraction fixture, after three seconds the share of pigment inside its own silhouette grows from effectively zero to 42.8% black and 51.1% ivory. Mean distance to the receiving geometry falls by 57.2% and 66.4%. Enabling absorption then transfers both colors into nonzero, finite retained deposits. These are simplified shallow-flow and surface-deposition controls, not a molecular simulation.

[Raw numerical results](numerical.json).

## Lifecycle and performance

The browser checks exercise loading, first entry, stationary circulation, collection, direct seeks, reverse steering, the final board handoff and context restoration. Native WebKit is tested separately from Chrome. Phone results use an emulated viewport on the same desktop machine.

The original worker preparation, packed material data, incremental uploads, bounded resources and fallback selection remain. The guide jump flood is cached while progress and geometry stay unchanged. The volume reduces compensated sampling during liquefaction; the liquid first draws at its own dye resolution, then uses the full veil grid during collection. This keeps fine sculpture edges aligned without oversampling the early fluid.

All 208 unit tests and the generated-page checks pass. Chrome's first-entry, stationary-motion and seek checks report zero GL errors or JavaScript exceptions. Native WKWebView passes 16 forward, hold, collection and reverse stages with no GL errors, shader warnings or exceptions. Context loss/restoration and the unavailable-float fallback pass. The final board handoff at P 1.196 differs by a mean 4.56/255 from the released board, below the existing limit of 12.

Two isolated 12-second passes at each viewport produce 2,880 measured frames, with none over 20 ms. Desktop p90 is 16.7–16.8 ms; phone p90 is 16.7 ms. The resolution governor remains enabled. Actual canvases are 2160×1350 for the 1440×900 ×2 desktop viewport and 488×1055 for the 390×844 ×3 emulated phone viewport. These are desktop hardware measurements, not physical-phone measurements.

[Tests and pages](checks.txt) · [Desktop timing](performance-desktop.txt) · [Phone timing](performance-phone.txt) · [WebKit](webkit.json) · [Desktop lifecycle](live-desktop.json) · [Phone lifecycle](live-phone.json) · [Context restoration](context.json) · [Float fallback](float-fallback.json) · [Board handoff](handoff.txt)

## Reproduce

```sh
node tools/site/serve.mjs --port 8100
node --test tools/site/tests/*.test.mjs
node tools/site/ink_piece_check.mjs
node tools/site/ink_fluid_check.mjs
node tools/site/ink_live_check.mjs --size 1280x800@1
node tools/site/ink_live_check.mjs --size 390x844@3
node tools/site/seam_perf.mjs --seam ink --size 1440x900 --dpr 2 --secs 12 --passes 2
node tools/site/seam_perf.mjs --seam ink --size 390x844 --dpr 3 --secs 12 --passes 2
python3 tools/site/build_pages.py --check
python3 tools/site/check_pages.py
```
