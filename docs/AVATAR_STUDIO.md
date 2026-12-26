# Avatar Studio: 3D avatars on the show

Webcam tracking (phase 1), plus the shared stage, dashboard controls and character select (phases 2 and 3). One webcam drives one 3D avatar in real time: head, face (blinks, mouth, smile, brows, eye direction), shoulders and torso, arms, wrists and every finger joint.

Everything runs on the streaming computer. The video never leaves it, and there are no subscriptions or per-use fees. These free, open-source pieces are bundled in `assets/vendor/`:

| Piece | Licence |
| --- | --- |
| MediaPipe Face, Pose and Hand Landmarkers | Apache-2.0 |
| three.js r160 and its GLTFLoader | MIT |
| three-vrm 3.7 | MIT |

## Try it

1. Open `avatar-studio.html` in Chrome on the streaming PC. Use `http://localhost`, the live site, or any https address; cameras don't work from a `file://` page.
2. Pick the camera and press **START CAMERA**. Allow camera access when asked.
3. Sit normally, look at the camera with a relaxed face and your mouth closed, and press **CALIBRATE**.
4. The **blank cartoon test avatar** loads by default and follows you. To use another character, load a `.vrm` file (VRM 0.x or 1.0, for example a VRoid Studio export). **JOINTED MANNEQUIN** switches to the simpler built-in figure.

## The blank test avatar

`assets/avatars/mana-blank.vrm` is a cartoon character made entirely in code by `scripts/avatar/build-test-avatar.mjs`, so we own it outright. It is a real VRM 1.0 file:
- a skinned mesh with the full humanoid skeleton: spine, neck, head, eyes, shoulders, arms, every finger joint and legs;
- face shapes for both blinks, the five mouth vowels (aa, ih, ou, ee, oh), happy, angry, sad and surprised;
- eye bones for looking around.

It's for testing, not for the show. Shawn's and Champ's avatars will replace it. To change its colours or proportions, edit the script and run `node scripts/avatar/build-test-avatar.mjs`.

The top-right readout shows:
- **tracked fps** and **drawn fps**;
- **camera→avatar** latency, which should be under 100 ms;
- milliseconds per tracker (face, body, hands);
- which parts are being tracked right now (FACE, BODY, LEFT HAND, RIGHT HAND).

## Two people

Open one page per person, each with its own camera:
- `avatar-studio.html?seat=shawn`
- `avatar-studio.html?seat=champ`

Each seat remembers its own camera, shot, background and calibration.

## OBS

Add a **Browser Source** with `avatar-studio.html?seat=shawn&obs=1`. That hides the controls and makes the background transparent. Size it to the canvas you want.

OBS's built-in browser blocks webcams unless OBS is started with `--enable-media-stream`. On Windows, add that to the OBS shortcut's Target.

A webcam can usually be used by only one program at a time. Give the face cams to Avatar Studio and keep the product cams in OBS.

## Checks for the first real run

- **Left and right.** Raise your right hand: the avatar raises its right hand, which appears on the viewer's left, like a normal camera.
- **Eyes.** Wink your left eye. If the avatar winks the other one, tick **Swap eyes**.
- **Head turn.** Turn toward your co-host and see whether the avatar turns the same way.
- **Hands while holding cards.** Note what glitches.
- **Speed.** Note tracked fps and camera→avatar ms on the real PC with **GPU** and with **CPU**, at 30 and 60 camera fps.

## Code

| File | What it does |
| --- | --- |
| `scripts/avatar/solve.mjs` | Pure math: landmarks to bone rotations and face expressions |
| `scripts/avatar/filter.mjs` | Smoothing (One Euro filter) and easing back to rest when tracking is lost |
| `scripts/avatar/rig.mjs` | The test mannequin and the VRM loader, behind one interface |
| `scripts/avatar/tracker.mjs` | MediaPipe setup; GPU first, CPU as fallback |
| `scripts/avatar/studio.mjs` | The page |
| `scripts/avatar/build-test-avatar.mjs` | Builds the blank test avatars |
| `scripts/avatar/wire.mjs` | Packs a tracked frame for the trip from a seat to the stage |
| `scripts/avatar/gestures.mjs` | Gesture detection (held, cooldown) |
| `scripts/avatar/moves.mjs` | Canned moves and the idle pose |
| `scripts/avatar/characters.mjs` | The character list |
| `scripts/avatar/avatar-room.mjs` | The room's avatar rules (settings, character select, gestures) |
| `scripts/avatar/stage.mjs`, `avatar-stage.html` | The OBS stage |
| `scripts/avatar-controls.js` | The dashboard panel |

Tests: `node tests/avatar-solve.test.mjs` and `node --import=./tests/helpers/cloudflare-modules-hook.mjs tests/avatar-stage.test.mjs`.

## On the show: the shared stage

Open **Dashboard → Whatnot → 🧍 3D AVATARS** and tap **CREATE / REPLACE AVATAR LINKS**. You get three links:

| Link | Where it goes |
| --- | --- |
| **Avatar stage** | An OBS Browser Source (transparent). Both avatars side by side, turned toward each other. |
| **Tracking page, host 1** | Open in Chrome on host 1's computer, with their webcam. |
| **Tracking page, host 2** | The same for host 2. |

Each tracking page sends its host's motion through the Live Studio connection: about 2 KB a frame, never video. The stage turns that motion into each character's pose itself, so anyone can wear any character. If the tracking pages and OBS run on the same computer, the motion also goes straight across in the browser, with no trip to the server.

The avatar links are separate from the overlay links, because they can move the avatars on the show. They last a year. REVOKE cuts off every stage and tracking page at once.

When a part of the body isn't tracked (a desk camera that can't see the arms, or someone leaning out of frame), that part rests in a relaxed idle pose instead of the T-pose.

## Controls

- **Stage:** show or hide the avatars; both or one; how far they turn toward each other; size; height; name plates. For each host: the seat name used in their link, the name plate, and the character.
- **Moves:** WAVE, CELEBRATE, POINT, BOW, SLAM, SHRUG and 👍 for either host. Each blends in over the live tracking and back out, and plays the same every time.
- **Gestures (arm switch, off by default):**
  - both hands up → CELEBRATE;
  - a thumbs-up → 👍.
  
  Each has to be held for half a second, then waits 4 seconds before it can fire again. The room checks the arm switch, so with it off a gesture does nothing.
- **Character select:** OPEN puts the select screen on the stage. P1 and P2 each move with ◀ ▶ and tap LOCK IN; tap it again to change your mind. When both are locked, a VS splash plays, then each host wears their pick and does that character's intro move. The screen has its own short sounds; OBS can capture this source's audio.
- **Preview:** shows the moves and the select screen right in the dashboard.

## Characters

They're listed in `scripts/avatar/characters.mjs`. For now that's two blank test avatars in different colours and the jointed mannequin. To add Shawn or Champ: put the `.vrm` in `assets/avatars/` and add a line to that file (name, colour, tagline, intro move).

## Not in this phase

- Cameo characters that take over a seat mid-show
- A soundboard
- Shawn's and Champ's own avatars, which need to be built as VRM models
