# Avatar props: how to build the models

These are the hats, gloves and mics for the show avatars. Upload each one in Avatar Studio under
**PROPS → Add a model from Codex**, then pick it for a host. The props work with any character,
whether it's a VRM or the jointed one.

## All models

- One `.glb` file each (binary glTF 2.0), up to **20 MB**. Keep it well under that: 1–3 MB is plenty.
- Units are **metres**, at real-world size. The studio scales each model to fit the character
  (hat to the head width, glove to the hand length, mic to about 22 cm), so close is good enough.
- Plain PBR materials (base colour, metal, rough, normal, emissive). No custom shaders, no animations,
  no skins or bones, no cameras or lights.
- Textures as PNG or JPG inside the .glb, 1024 px or less.
- Original designs only: no real team logos, brands or characters.

## Hat (`hat`)

- **Origin**: centre of the opening, at the bottom edge where it sits on the head.
- **Up** is +Y. **Front** (the brim or bill) points toward **+Z**.
- The head goes up into the hat from the origin. Leave the inside open; there's no need to model a head.
- The hat can be worn at any tilt or turned backwards. The studio keeps it however the host put it on,
  so don't bake in a tilt.

## Glove / gauntlet (`glove`)

- Build a **LEFT** hand. The right hand is the same model, mirrored.
- **Origin**: the wrist, at the middle of the cuff opening.
- **Fingers** point toward **+X**. **Palm** faces **-Y**. **Thumb** is on the **+Z** side.
- Model it open and flat, fingers straight. The avatar's own fingers curl under it.
- A cuff or bracer can run back past the origin (toward -X).

## Mic (`mic`)

- **Origin**: the middle of the handle.
- **Up** is +Y, with the head (the grille) at the top.
- A handheld mic is about 20–24 cm long overall.

## Books

These aren't models. Each host has a book box on their counter holding this week's FOC covers (loaded in
Avatar Studio under **BOOK BOX**). The host reaches in and pulls out the next one.
