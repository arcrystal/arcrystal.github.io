# Living ink: the liquid beat (P ≈ .71–.83)

Recorded November 29, 2026, on localhost:8100, after stage 1 ([ink-fluid-v7](../ink-fluid-v7/README.md)). The
plan's third beat: "dense regions become cohesive liquid while thin fringes remain smoky; broad folds narrow into
flowing ribbons that approach individual pieces." Stage 1 left it as a faint haze over the whole frame.

[Desktop film](desktop.mp4) · [Phone film](phone.mp4) (films stay on disk, outside the repository) ·
[Desktop contact sheet](desktop-contact.jpg) · [Phone contact sheet](phone-contact.jpg)

Frames at 1440×900 @2 on a continuous scroll: [stage 1 at P .775](frames/stage1-P0.775.jpg) ·
[now at P .70](frames/live-P0.70.jpg) · [P .775](frames/live-P0.775.jpg) · [P .82](frames/live-P0.82.jpg) ·
[P .775 after a seek](frames/seek-P0.775.jpg)

## What changed

- **Cohesion gathers the ink into ribbons.** As ink condenses it drifts up the gradient of its own smoothed
  concentration (blurred over ~2.6 velocity cells), but only across the local flow, so folds narrow into ribbons
  that run along the streamlines. Faint haze does not gather and stays a smoky fringe. The drift fades as ink nears
  a liquid's full concentration (no hairs), carries its own continuity term (no ink created) and hands over to the
  pieces' collection between P .82 and .87.
- **The texel-scale "condense" exchange is gone.** Its pairwise uphill fluxes drew axis-aligned blocks and lines.
- **The stage reaches liquid at real concentrations.** "Dense" is now judged at 0.03–0.4 per layer (it was 0.05–0.9,
  above what the ink ever reaches, so most ink stopped half-liquid).
- **Liquid light.** A deeper, less scattered core, a satin crown, a glint along the meniscus and a crisp rim; colour
  only, never alpha. Derivatives use an eight-sample ring (no grid-aligned outlines) and the shaded slabs are
  reconstructed with a cubic B-spline (no stair-steps from the light cache's cells).
- **A seek rebuilds the same ink.** Rebuilt packets thinned with the square of their radius, so after a jump the
  carrier held 2.1× the ink of a continuous scroll; they now thin with its cube (0.38 vs 0.44 black after a seek).

## Results

| Check | Result |
| --- | --- |
| Unit tests | 218 / 218 pass |
| GPU checks | ink_fluid (now with a cohesion test), ink_phase, ink_occupancy, ink_piece, ink_fallback pass |
| Cohesion vs the same water without it, 2 s | unevenness 0.74 → 1.83, ink drift −0.03 %, peak 2.5 (bounded) ([numerical.json](numerical.json)) |
| Stage vs extinction | 0 alpha change, 0 support mismatches |
| Live checks | desktop and phone pass ([desktop](live-desktop.txt), [phone](live-phone.txt)) |
| Handoff | 32 / 32 volumes on arrival, no delayed flights, final mean difference 4.82 / 255 ([handoff](handoff.txt)) |
| Films | zero GL errors at every stage; desktop 32 / 32 filled by P 1.04, phone 31 / 32 then 32 / 32 at arrival |

Frame times (rAF intervals, Apple Silicon, hardware Chrome; phone emulated):

| Pass | P .6–.8 (liquid beat) | P .8–1.0 | pieces filled during the pass |
| --- | --- | --- | --- |
| Desktop 1440×900 @2, 12 s | 0 frames over 20 ms | 6 over (stage 1: 6) | 23 / 32 |
| Desktop 1440×900 @2, 24 s | 0 | 0 (stage 1: 0) | 29 / 32 |
| Phone 390×844 @3, 12 s | 0 | 0 (stage 1: 1) | 16 / 32 |

Running cohesion while the pieces collect (past P .87) cost about 15 frames in the 24 s pass, so it hands over by
then. A second back-to-back 12 s pass is slower in P .8–1.0 with or without cohesion (22–56 frames over); that is
the collection under a repeated fast scroll, which stage 2 replaces.

## Open

- After a seek the liquid beat is bolder (dark satin bodies and ivory sheets) than on a continuous scroll, where
  ten seconds of mixing spread the same ink wider; the ribbons there are mid-grey.
- On the phone the beat is still sparse (as at stage 1): fewer heads fall inside its narrow view.
- The smoke-fold reference named in the plan is still missing.
