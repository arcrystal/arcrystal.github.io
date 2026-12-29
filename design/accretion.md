# Gravity becoming a track

The homepage transition from Science into Racing takes **20.75 seconds** on both desktop and touch at the player's 0.6 screens per second. That is 12.45 screens including the lead-in. Manual scrolling can stop or reverse anywhere. The camera, breakups and trajectories follow the scroll position. Surface circulation and a gentle orbital drift can continue while the viewer holds a frame.

In `lerp.js`, `GRAVITY` pairs playback times with the shader coordinate P. A monotone cubic carries velocity through the cues. `glassEase` maps scroll distance to progress and `glassRaw` inverts the same curve. Small wheel steps use a critically damped response inside the shot. Large seeks and both ends follow the page directly.

| Playback (s) | P | Action |
| --- | --- | --- |
| 0–0.98 | −.2–−.129 | Science holds in place. The jets curl into the pulsar and the core contracts to a point. |
| 0.98–3.37 | −.129–.18 | The pulsar erupts. Successive shells break up the lettering and carry the grains into the turning gas. |
| 3.37–5.65 | .18–.318 | The cloud flattens. Dust starts gathering around the future planets and moons. |
| 5.65–7.55 | .318–.43 | The central cloud condenses, the photosphere lights up and dust coils into the planets. |
| 7.55–7.95 | .43–.458 | The orbits spread out. A veil of loose grains continues to turn between the planets. |
| 7.95–8.54 | .458–.497 | The sun swells into a red supergiant. |
| 8.54–9.34 | .497–.530 | A shock exposes a blue-white core. The shell falls back and the sky bends around the shrinking core. |
| 9.34–9.93 | .530–.540 | The last point of light goes out. A ripple crosses the starfield as the shadow and its rim come into focus. |
| 9.93–10.60 | .540–.564 | The rocky worlds collide as the mirror overtakes its ringed companion. |
| 10.60–11.46 | .564–.599 | The pair compresses and fractures. Material from both worlds and the rings curls into orbit. |
| 11.46–13.23 | .599–.667 | Two more impacts send ribbons of molten rock and blue ice around the shadow. |
| 13.23–16.75 | .667–.86 | The camera moves closer to the disc. The streams merge and the first lane boundaries emerge. |
| 16.75–18.83 | .86–1.02 | The lanes cool and the first lap begins. The camera follows the oval toward Racing as the lens relaxes. |
| 18.83–20.34 | 1.02–1.14 | The camera rises and the straights open. Light runs across the cooling grains to the finish line. |
| 20.34–20.75 | 1.14–1.2 | The track settles into the tile. A single light keeps running as Racing takes over. |

Click navigation keeps its own point sink, clocks and page aperture. A small fracture-only texture is uploaded before the orbit bake so clicks can start immediately. The bake leaves the click data intact.

## Physical model and deliberate transformations

`worlds-plan.js` assigns each remnant to an orbit that needs little change of direction or radius. Secondary condensations start on an arm of a remnant. Moons separate from the clouds of their hosts. From P .262 to .43, `joinOrbit` eases each planet into its prograde angular rate `Ω(r)` and interpolates its radius in log space. The renderer spreads the projected orbits from 64% to 100% of their full extent over P .246–.463. The inclination starts at 36° on narrow screens or 54° on wide screens and reaches 70° over P .47–.54.

Each pair starts closing .062 of progress before contact, with the two masses proportional to the cubes of their radii. The mirror and ringed planet accelerate into their final turn, especially in portrait where foreshortening is stronger. At contact the planner matches the closing speed in projection. An initial impulse and slower yielding of the mantle bring the centres about 13.4% of their combined radii closer together. The approach, apparent sizes and stellar collapse are choreographed.

A connected web of cracks divides each world into facets. The mirror and its companion release 176 and 138 plates on wide screens, 92 and 68 on small screens. Fractures concentrate near the impact, with one larger patch reserved for the final reflection. Samples on a golden-angle spiral estimate how much of the parent surface each piece carries. The pieces and the existing dust belt make 3,000 particles on wide screens and 1,050 on narrow ones. Visible area and assigned mass are separate. Total mass is normalized to .01.

Every fragment starts on the moving face of its parent. The blow sets its inward speed and angular momentum. Outer fragments launch below circular speed. The target circular orbit for each piece lies between radii 5.45 and 9.8, with launch speed limited to keep it bound. A short projected spray curls with the orbit and draws back onto the baked path over .060 of progress. `debrisAt` applies that displacement to the head and its trail together. The rocks retain their thickness and glowing edges as they tumble.

`acFed` in `glsl/accretion.js` carries a wake from each collision at the angular speed of the plasma. `acWinding` measures each shard’s travel from its unwrapped launch angle. `acMelt` requires at least .33 of a turn for a splinter and .53 for a broad facet, with up to .16 of a turn of variation. Heat builds over the next .43 of a turn as the disc forms. Each hot head stretches into its own ribbon. A plunging grain passes under the shadow and never returns. The inner streams begin to fill at P .709 and the continuous disc reaches the outer edge by .84.

Units are `r_s=GM=1`, so `c=√2`. The Paczyński–Wiita potential is `Φ=-1/(r-1)`, acceleration `a=-x/[r(r-1)²]`, circular angular frequency `Ω²=1/[r(r-1)²]`, and radial epicyclic frequency squared `κ²=(r-3)/[r(r-1)³]`. Thus the stability boundary is 3. The visible target annulus is 3.6–12. The absorbing boundary is 1.85, safely before the singularity.

The worker stores the solver clock and the visible rotation together. The solver clock starts at P .56 and follows the launch timing through P .64. Over P .64–.67 a smooth velocity ramp brings the orbital motion at radius 8 up to the speed of the plasma. The remaining simulation time runs in proportion to elapsed playback seconds. At P .86 the clock reaches 294.36 simulation units. The belt inherits the ratio of the two clock slopes at launch so its grains cross P .56 without a change of speed. Individual fragments move on their own orbits, with faster circulation near the centre.

The worker finds neighbours with a spatial hash of width `h=.52 min(1,3300/N)` for `N` particles. Each pair has reduced mass `μ=mi mj/(mi+mj)`, weight `w=max(0,1-d/h)` and damping coefficient `γ=.55√(ΩiΩj)`. Over a step of length `δ` the friction impulse multiplies relative speed along the line of centres by `exp(-γw²δ)`. Equal and opposite impulses conserve pair momentum and angular momentum. Weak pressure uses the mean of the two squared circular speeds, with `c_s=.04v_K`.

The integrator places forward and reverse half-step pair sweeps between the gravitational kicks and drifts. Between the sweeps, gas drag multiplies each particle’s radial speed by `exp(-ΩΔt)` without applying torque. Both damping operations convert lost kinetic energy to heat. The ledger radiates heat on a 12-unit timescale and the remaining specific heat warms the visible fragments. This particle model approximates dissipation in gas.

At P .86 the worker measures how much bound material lies at radii 3.3–13 with radial speed below .30v_K and tangential speed within .30v_K of circular. The run ends at a fixed time. With Δt=.12 the measured fractions were as follows.

| Viewport | Collected mass | Collected particles |
| --- | --- | --- |
| 1440×900 and the four larger desktop runs | 99.98% | 99.87% |
| 390×844 | 99.88% | 99.62% |

Halving the step changed collected mass by less than .15 percentage points on both reference layouts. `accretion_check.mjs` requires 85% by mass and 80% by count. All surviving pieces keep their physical paths until the lanes begin to form.

## Supernovae and solar collapse

Science sticks at its reading position, leaving room for the last line on short screens. The bottom of the incoming spacer gives the band's position in the document even while the text is pinned. The live pulsar keeps spinning while `gatherPulsar` draws the jets inward. At P −.129 the point at the centre of the measured stage erupts. Both the sharp flash and the gas pass use that centre. `dewFront` carries the shell into the original remnant's path by P .039, when the first grains can start feeding the planets.

`scene/science-ink.js` samples the browser's line breaks, type, marks, link and information button. At the flash each occupied sample becomes a small quad. In `glsl/science-ink.js` the first pressure front to reach a stroke breaks it into clusters of grains. They curl outward and join the turning sheet. Each grain counts only the shear after its release. The extra light disperses by P .254. Scrolling back restores the lettering and live links. The navigation stays available throughout.

Seven stars erupt in the wide layout and four in the narrow one. In `glsl/remnants.js`, `snFront` moves the centre and outer rim of each shell. `snEjecta` lights both walls of the first, third and final explosions. The third shell reaches 78% of the viewport diagonal. Dark dust crosses pale blue and slate gas, with copper and gold concentrated along the crests. In `glsl/dew.js` the expanding shocks illuminate the Science sky at each parcel’s original location. The nearer stars move across the shells. Intervening dust obscures distant points and cuts shadows into the illuminated gas.

At 2.31 seconds the expanding shells start to curve into the planetary orbits. The local rotation of each shell subsides as the larger swirl takes over. Both turn counterclockwise on screen. `snMotion` integrates the angular speed in elapsed time separately from compression, which starts at P .142. A single ray through the moving material locates the Science cloud, unspent giants, flares and sharp knots. `snMaterial` traces the gas back to its source and `snCarried` moves grains forward along the same path. The cloud flattens before it contracts radially. Inner material turns faster. From P .264 to .428 the outer folds disperse around the planetary orbits while denser knots contract toward the star.

The foreground dust in `glsl/whirlpool.js` winds around the same fixed centre. Nine folds tilt and curl at different rates, and the grains follow the same paths as the gas. The underlying sheet turns through two local eddies. The inverse projection undoes them in reverse order. The folds disappear by P .390 as the planetary streams take over. All of this motion is local to the material. The camera stays centred and level.

`STREAM_VS` projects a tilted region of the surrounding gas for each world. Grains arrive from all azimuths. The angular displacement in `dustTurn` increases logarithmically toward the centre. `MOTES_VS` carries individual grains inward and `STREAM_FS` inverts the same rotation to recover the original uneven gas density. The leading edge reaches each seed before its first solid crust forms. `accreteWorld` wraps the last grains around the growing core. The crust cools unevenly, revealing bands or metal, and gaps in the early ring arcs close.

Each shell or secondary knot supplies 19 filaments. Six feed the star and the rest feed that source’s planet or moon. All filaments from the star’s own source feed the star. The renderer assigns 20,748 grains on wide screens and 9,120 on narrow ones. Each grain has a fixed launch position, capture time and arrival time. Reversing the scroll retraces the path to the parent shell.

The outer folds leave loose dust between orbits from 5.34 to 11.44 seconds. `snCirrus` traces the diffuse light back to the sheet at P .301. `looseGrain` projects 7,600 glints on wide screens or 2,600 on narrow screens through the same turns. These optical tracers add no solver mass. As the planets finish gathering, the dust speeds up smoothly between P .399 and .517. Inner grains overtake outer ones, stretching the knots into arcs. The last light crosses the arcs from the inside out. The sheet contracts as the star collapses and drains into the first impact wakes.

In `glsl/solar.js`, a tilted cloud contracts into the photosphere. `solInfall` winds the gas into narrowing filaments that cross the growing limb, with the last dust arriving on the far side. Three impacts raise arches at P .361, .381 and .401. The red giant sheds its mantle at P .497. A shock runs outward while the core contracts. Material falls back in uneven streams, exposing the last blue-white point. The photosphere, penumbrae and reflection share one radius. `solarLight` illuminates the nearby worlds at each stage. The sky starts bending at 9.02 seconds. The last point and its reflection disappear at 9.34 seconds.

At 9.46 seconds, `snRipple` sends one subtle gravitational wave out from the forming shadow. This stylized distortion uses elapsed time to move through the frame in 0.83 seconds. The shader displaces individual grains and traces the starfield and gas through the opposite offset. A small change in brightness follows the compression and recoil. The horizon stays centred and the bodies keep their orbits.

## Camera and collisions

`gravityCamera` keeps the frame centred at 1× with no roll through formation, stellar collapse and all four impacts. The orbit plane tips and the projected bodies grow within that wide view. Magnification rises over P .667–.807 to 1.115× on wide screens and up to 1.53× in portrait. It holds through .857 and returns to 1× by 1.02. `gravityRay` applies the inverse transform to the background.

The forming planets pick up their orbital motion over the full descent from P .262 to .43. Nearer wisps continue turning behind them as the dust settles. `orbitalClock` advances each free orbit in elapsed seconds from settlement to contact. Each pair keeps its original meeting angle. The mirror resumes its closing motion before contact, and the remaining pairs recover their launch speeds during compression. Moons take slightly longer arcs to clear their neighbours. The worker packs 1,000 intervals up to contact and 64 through release for each body.

Both layouts use the same four contacts. `MEETS_FS` draws the impact light across the intact worlds and the fragments that replace them. The release times mark the nominal start of each pair’s breakup. Splinters near the seam can leave slightly earlier.

| Contact (s) | Contact P | Release (s) | Release P | Impact |
| --- | --- | --- | --- | --- |
| 9.93 | .540 | 10.50 | .560 | A grazing blow throws a fan of molten mantle off the rocky pair. |
| 10.60 | .564 | 11.04 | .582 | A seam opens between the platinum and ringed worlds. Molten material spreads perpendicular to the impact. |
| 11.46 | .599 | 11.75 | .611 | An atmospheric wake rolls into a turbulent bow around the smaller world. |
| 11.98 | .620 | 12.25 | .630 | The brittle pair sheds a widening shower of cold glints. |

The gas giants have differentially rotating bands and a co-rotating storm. The rocky pair exposes incandescent fissures through dark basalt. Reflected rays on the platinum world test the approaching globe and its inclined ring sheet separately. A common ring profile controls the visible dust, its shadow and the reflection. Gaps and moving grains resolve as the ringed world approaches the mirror.

The mirror and ringed planet press together for about 0.122 seconds before their fracture webs begin to open. `pressLimb` flattens the facing hemispheres and moves their rings and cracks with them. A pressure wave precedes the ejecta. The neighbours reflect the flash and the heat from the opening crust.

`moltenBlade` follows the moving seam. Across it, successive folds of vapor interrupt a white core with incandescent threads and ash. The same draw pass adds up to 8,500 optical tracers on wide screens and 4,300 on small ones. They start on the compressed surface and inherit its orbital motion, with separate launch times for the early jet and the later spray. The impulse dies away as each tracer curves onto the guiding orbit of the mirror facet. Their light merges with the disc between P .667 and .746. They carry no mass in the simulation.

The plates retain the original surface and cracks as their edges separate over .011 of progress. The mirror and its plates share the same reflection calculation in `reflectedWorld`. One broad plate carries the image of the ringed companion across the break and completes its first turn near P .686.

The ring breaks from the contact side outward over .016 of progress. `ring-debris.js` releases grains from ridges at 1.79 and 2.18 planetary radii. The two streams shear away from a surviving mirror facet’s baked radius and azimuth. The ridges wind into the glowing disc by P .839. These tracers add no mass to the solver.

At the final impact, `iceCrystal` launches 2,400 glints on wide screens or 640 on narrow screens from the contact line. Each follows a specific plate from one of the two worlds. The ice fans out, shears along the orbit and returns to the plate’s lensed path. Angular travel controls the change from blue to gold on both the ice and its curved trails. The glints merge with the disc after rounding the near bend.

Each debris trail uses four curved spans. Surviving primary pieces begin to cool into rubber grains at P .86 and trails end by 1.035. Absorbed pieces and secondary optical images never deposit rubber.

## Optics

`gravitySky` in `glsl/dew.js` bends two layers of stars and a backlit dust filament with a thin-lens approximation. Sampling the same source coordinates on opposite sides produces paired arcs. This effect builds over P .522–.539 and recedes over .66–.79. A soft shadow gathers under the last point of light. The black centre reaches the critical radius `b_c=3√3/2` at P .539. A passing star stretches into two arcs as the brighter side of the rim sharpens first. The renderer measures the projected pixel footprint to keep the irregular rim thin.

For the disc and fragments, the worker integrates Schwarzschild rays in the ray plane using `u''+u=1.5u²`, `u(0)=0` and `u'(0)=1/b`. It stores reciprocal radii and escape deflections on a grid concentrated near the critical impact parameter. An inverse table maps emitter radius and viewing angle to primary and secondary images. The render loop uses these tables for the surface, particles, ribbons and faint reflected sky. One in eight fragments also contributes a secondary image.

The angular emission shift follows `sqrt(1-1/r) sqrt(1-β²)/(1+β sin(i) cos(φ))` with artistic exposure. `acEmission` layers broad dark troughs, turbulent ridges and fine incandescent knots. The hottest inner strands approach platinum white, grading through gold into copper at the outer edge.

## From the disc to the track

`DISC_CLOCK` supplies a constant angular clock from the first stars to the landing. Sky parallax, the dust, solar convection, surface spin and free orbits use this clock. The worker samples the inverse score every .000125 of P and packs the values and slopes alongside the orbital data. `acClocks` interpolates consecutive samples. At the player’s speed the disc turns at 3.32 radians per second from the first wakes through the fully lit disc. Reversing the scroll reverses that motion.

At peak brightness each ray also samples the gas at two heights. For elevation β, the crossing angle is ψ − asin(sin(β) / h), with h the length of the vertical projected into the plane of the ray. `acLayer` uses the small-angle approximation for the offset and the same bending table as the midplane. A cooler, denser bank crosses in front of the shadow, and hot raised filaments trace the far arc. The two layers cool away as the pressure wave writes the track.

At P .807 the first foreground filament starts aligning with a lane boundary. Three more follow at intervals of .011. The platinum glint starts circling the inner rail at P .829. An outward pulse at P .86–.93 carries all nine copper boundaries around the disc. The worker assigns the grains to eight bands in order of their radius at collection. The GPU brakes each orbit from .882, spreading the stopping times from the inner lanes outward. When the viewer holds a frame, a separate viewing angle eases up to .51 radians per second. Scrolling again retains that offset. The drift stops at .882.

Each shard uses its final orbital phase and assigned lane to find a cell on the rubber. The particle and surface shaders share the same offset inside that cell. The particle loses its glowing tail and settles onto the textured crown of the grain. There are 512 cells around each of four rows per lane. The ash, relief and chalk use arc length around the same changing oval, so they stay aligned when the track stretches and settles into its tile.

At .94–1.02 the lens relaxes. For each image spoke two endpoint samples and two slope corrections invert the same projection that carries the shards. Fire, lane markings and cooling rubber share one material radius. The near face passes in front of the circular shadow as the far limb bends above it. A moving chord in the sheared disc sweeps the grass over the closing pupil. The glint at its tip follows a shallow hook and meets the inner rail at the same position and velocity as the first lap light. Each lane’s segment of the start line catches the light as its runner arrives.

The surface cools toward terracotta from .93 to 1.02, with the inner lanes cooling first. At 1.02–1.14 the shape family is a concentric capsule with straight half-length `.25 S(s)` and radius `(1-S)ρ_disc(q)+Sρ_track(q)`, where `S=6s⁵−15s⁴+10s³`. The camera lifts from 70° to acos(.86), retaining the −12° orientation. Particle orbital phase remains unwrapped; the late physical radial velocity decays continuously, and orbital speed changes through the integral of a smooth velocity ramp. Full projected motion, including shape, camera and tile translation, determines fragment orientation and ribbon tangents. Lensing has finished before the camera rises.

Between .927 and .959, a streak sets off along each boundary. Each completes one lap in .149 units of progress. Its luminous core leaves a cooling wake that narrows into white paint about 6.5% of a lap behind it. Light catches the crowns of the embedded grains as the streaks pass. By 1.13 every border uses the final paint coverage. The track moves into its tile from .96 to 1.14, where the shared `trSurface` keeps the rubber, turf, finish line and a single light running a 14-second lap. Text appears from 1.08 and the hold releases at 1.2.

## Data and performance

While Racing covers the whole viewport, the outgoing Science section stops drawing its own copy of the same sky. The scrolling shot caps the scene at 1.1 million pixels while the skies and shock fronts overlap. At P .38, as the dust clears, the limit rises to 1.85 million pixels. A separate texture holds up to 480,000 samples of diffuse gas. Stars, fast knots, silhouettes and flying grains are drawn separately from that smaller texture. At rest, the gas updates at about 30 Hz until P .475, when the renderer keeps the last gas texture. Science's water surface recedes during the first ignition.

`accretion-plan.js` runs only in the dew worker. Polar histories retain unwrapped angle. The Hermite fit targets .22 pixels at a scale capped at 62 pixels per unit. Intervals with either endpoint inside radius 3 get two additional probes near their ends to resolve the change in angular velocity at capture. Sixty-four time bins give a bounded binary lookup (at most eight steps, no trajectory construction). Cancellation is checked every 80 integration steps. The worker fits each history from paged buffers and releases the samples. Card changes reuse one packed texture template and update its layout fields. Data use a transferable RGBA32F texture, incremental 32-row uploads, instanced facets and four-span ribbons. The scene needs one mipmapped sky snapshot. It draws the glacier live when daylight reaches each pixel. Scroll controls fracture, collection, the outbursts, cooling and the shape change. A display clock adds gentle prograde rotation to the collected material, shared by each shard and its ribbon. The painted lanes inherit traveling light while the last shards melt.

Resource eviction limits the combined active/previous textures, including the temporary click texture and optical tables, to 32 MiB desktop / 16 MiB phone. Obsolete uploads and simulations are cancelled. Reduced motion, paused motion and unavailable WebGL retain the static finished artwork. Fallback selection stays stable during a traversal.

On a fresh homepage visit the opening screen waits for shader compilation, the orbit texture, terrain, fire and ink. It offers immediate entry with motion paused. Static and reduced-motion visitors enter as soon as their page has mounted.

## Reproducible checks

- `node --test tools/site/tests/accretion.test.mjs` checks ten-orbit conservation, pair impulses, heat accounting, the innermost stable circular orbit, reference optical rays, nested geometry and pacing.
- `node --test tools/site/tests/worlds.test.mjs` checks the clock and its inverse, the dust supply to each world, contacts, clearances, launch paths and the separate click data. The phone run checks that each planet fragment enters the shadow or completes a full orbit.
- `node tools/site/accretion_check.mjs /tmp/accretion-numerics.json` runs full desktop and phone bakes at Δt and Δt/2, plus four larger screens up to 3840×2160. It checks packing, mass, heat, angular momentum, fit error, lane assignments, texture size and tile independence. It fails if collection changes by at least three percentage points between time steps.
- `node tools/site/track_check.mjs --full --size 1440x900 --out /tmp/accretion-desktop` checks plumes, flying grains, impact jets, ring debris, seeks, moving playback, reversal, shaders, frame pacing and the released tile. Use `--lifecycle` to exercise resize and click navigation. Use `--context-loss` to test recovery of both the dust streams and the orbit renderer. The flags `--preset nowebgl`, `--reduced-motion` and `--paused` exercise the fallback views.
- `node tools/site/accretion_movie.mjs --full --size 390x844 --out /tmp/accretion-movies` records timestamped forward and reverse movies and a synchronized contact sheet. Omit `--full` for a slower study of the finale.
- `node tools/site/accretion_click_check.mjs` checks that the header goes directly to Racing and the next-page card from Science still renders the glass entrance.
- `node tools/site/perf.mjs --strict`, the complete test suite, page builder `--check` and `check_pages.py` retain the previous gates.

## Sources

- Abramowicz, [The Paczyński–Wiita potential: a step-by-step derivation](https://arxiv.org/html/0904.0913).
- DL-SDG, [Dissipative particle dynamics formulation](https://dl-sdg.github.io/RESOURCES/DOCUMENTS/DPDIntro.html). The implemented cooling surrogate omits the equilibrium stochastic thermostat.
- Bruneton, [Real-time High-Quality Rendering of Non-Rotating Black Holes](https://ebruneton.github.io/black_hole_shader/paper.pdf). The reduced tables here integrate the same Schwarzschild ray equation; they are not a copy of the paper's complete beam-filtering renderer.
- NASA, [Anatomy of a black hole](https://science.nasa.gov/universe/black-holes/anatomy/).
