# Living ink, stage 1: plumes from finite drops in a 3D carrier

Recorded November 29, 2026, on localhost:8100. The first stage of the plan "Living ink: plumes, smoke folds,
and visibly filled chess pieces": the carrier and its sources. Cavity filling and piece geometry are unchanged
(stages 2–3).

[Desktop film](desktop.mp4) · [Phone film](phone.mp4) (films stay on disk, outside the repository) ·
[Desktop contact sheet](desktop-contact.jpg) · [Phone contact sheet](phone-contact.jpg)

## What changed

- One three-dimensional water field: a staggered XYZ velocity grid across the pigment layers (96 × 6 desktop,
  64 × 4 phone), pressure-projected as a volume with 16 / 12 warm-started sweeps. Pigment (448 × 6 / 256 × 4)
  crosses between layers through the same face fluxes, in conservative form.
- Every drop releases one finite packet where it lands: a lumpy vortex-ring head, a torn skirt and a narrow
  stem, plus a short downward impulse. The baked whole-plume source bands, the head emitters and the jets'
  pigment are gone; jets and dipoles stir momentum only.
- Heavy ink in a stratified bath: each family's head descends with entrainment drag and settles at the height
  of its own piece, then spreads as a sheet.
- One transported stage coordinate (plume → smoke → liquid), mass-weighted material coordinates, age and level.
  The stage changes light and constitutive behaviour, never extinction.
- Self-shadowed lighting; billowed lobes on the transported coordinates of fresh heads.
- The carrier lives in the underwater camera's space; the display re-projects it through the moving camera.

## Results

| Check | Result |
| --- | --- |
| Unit tests | 218 / 218 pass |
| Projection across depth (600 sweeps) | residual divergence 0.04 % of the input; water moves across depth |
| Transport, 2 s | mass drift −0.04 % (black and ivory); pigment crosses slabs with the water |
| Finite drops | 54 / 54 landed drops release one packet; 4 s held: +0.000 % mass |
| A single head | descends and settles towards its level ([numerical.json](numerical.json)) |
| Stage vs extinction | 0 alpha change, 0 support mismatches |
| GPU checks | ink_fluid, ink_phase, ink_occupancy, ink_piece, ink_fallback pass |
| Live checks | desktop and phone pass ([desktop](live-desktop.txt), [phone](live-phone.txt)) |
| Handoff | 32 / 32 volumes on arrival, no delayed flights, final mean difference 5.27 / 255 ([handoff](handoff.txt)) |
| Films | zero GL errors at every stage; desktop 32 / 32 filled by P 1.04, phone 30 / 32 then 32 / 32 at arrival |

Frame times (rAF intervals, Apple Silicon, hardware Chrome; phone emulated):

| Pass | p90 every stretch | frames over 20 ms | pieces filled during the pass |
| --- | --- | --- | --- |
| Desktop 1440×900 @2, 12 s | 16.7 ms | 6 (P 0.8–1.0) | 23 / 32 |
| Desktop 1440×900 @2, 24 s | 16.7 ms | 0 | 30 / 32 |
| Phone 390×844 @3, 12 s | 16.7 ms | 1 | 18 / 32 |

The committed v6 baseline on the same machine fills 32 / 32 in the 12 s pass with no frames over 20 ms. With
finite packets, the ink a piece needs arrives with its own family's plume; in a very fast scroll some pieces wait
for it, and their collection work costs the occasional frame. Stage 2 replaces this collection.

## Open

- The liquid beat (P ≈ .75–.80) is faint haze rather than cohesive ribbons.
- The smoke-fold lighting reference named in the plan was not available; the plume reference is the upper-left
  study in `static/site/scene/data/ink-density.webp`.
