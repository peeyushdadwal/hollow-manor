# HOLLOW MANOR — co-op multiplayer horror escape  (v4)

Original characters, up to 6 players per room.

## Run
    npm install
    node server.js
Open http://localhost:3000. Create a room, share the 4-letter code (or "Copy invite link").
Friends on the same Wi-Fi use http://YOUR-LAN-IP:3000. To play over the internet, deploy to any
Node host (Render, Railway, Fly.io) — it serves the game and the websocket on one port ($PORT).
Add `?low` to the URL for low-spec PCs (no shadows/MSAA).

## Level editor
With the server running, open **http://localhost:3000/editor.html**. A standalone tool (not part of
the game itself) with two modes, switchable from the top bar:

- **Layout mode** — a 2D top-down grid painter for the map itself. Paint walls, floors, doors, windows
  and stairs tile-by-tile (click or drag; clicking an existing tile of that type erases it back to
  floor), drag out rectangles with the Room tool to name/rename rooms, resize the whole grid, and undo
  freely (Ctrl+Z). Scroll to zoom, right-drag or Space-drag to pan. This is how you build brand-new
  maps/floor plans from scratch.
- **Furniture mode** — the original 3D placer: drag in your own `.glb` models (or use the built-in
  placeholder shapes), click-place them on the floor plan, and drag the on-screen gizmo to move,
  rotate, or scale (hold uniform scale for proportional resizing). Toggle a player reference figure
  (true in-game eye height/collision size) to sanity-check scale and sightlines, with an optional
  first-person preview. Room names are labeled right on the floor so you always know where you are.

Press **Export Map + PROPS** when you're done — it opens a ready-to-paste snippet containing the
map grids, room list, and furniture array for `shared/map.js` (older copies of that file need one
small manual addition, noted in the export's own comments, to support the new window tile).
See the in-editor hint box (bottom-left) for the full keyboard shortcut list in either mode.

## Controls
WASD move · M minimap · Shift sprint (loud) · C crouch (quiet) · F flashlight · hold E interact/revive · mouse look
When down or escaped: SPACE spectate · A/D (or click) switch player

## What's new in v4
- **Character select** (join screen + lobby, with a rotating 3D preview; remembered between sessions): The Bean (the original),
  The Explorer (safari hat, vest, big backpack), Ivy (long hair, ponytail, skirt)
- **Crouch fixed** — knees bend, hips drop and the torso leans forward (no more squashing; the legless Bean just hunkers down)
- **Teammates' flashlights are subtle** — the beam fades out along its length and the light they cast is weaker and shorter
- **Revive progress** is shown to the downed player ("BEING REVIVED BY <name>")
- **Minimap** (host setting: off / explored areas only / whole house). Press **M** to cycle small -> large -> hidden.
  Shows you + facing, teammates (downed ones pulse red), fuse box & gate, and objective markers when Tips include markers.

## What's new in v3
- **Host game settings** (lobby -> "Game settings"; everyone else can view them)
  - Difficulty presets: Easy / Normal / Hard (the original balance) / Nightmare, then tweak anything -> "Custom"
  - Monster speed, sight, hearing, head start, pause-after-catch, each monster on/off
  - Player speed, flashlight power, sprint timer on/off + sprint seconds, revive time
  - Randomise fuses / key / crank, tips (alerts, map markers, both), random-scare frequency, location names
- **Randomised objectives** — 3 fuses and the key spawn in different rooms each run; the crank spawns only in the cellar
- **Tips** — periodic "a fuse is lying in the Library" alerts and/or on-screen waypoint markers
- **Mother Vesper's weakness fixed** — crouch + flashlight off hides you (she only notices you from ~2-3 m, and gives
  up a chase twice as fast). Light on = beacon, standing in the dark = ~9 m, sprinting = loud. She also has a vision cone now.
- **New survivor model** — legs/arms animate, backpack, hair, flashlight held in hand with beam, crouch & downed poses
- **Location name** bottom-centre, **revive waypoints** for downed teammates, **spectating** when down/escaped
- **New visual scares** — watching eyes, a shadow sprinting past, static burst with a flashing face

## The 4-stage escape (shared by the team)
1. Find 3 fuses, repair the fuse box (power on, monsters get faster)
2. Find the brass key, unlock the cellar (releases Warden Grimm)
3. Take the gate crank from the cellar
4. Crank the gate open (8 s, triggers an alarm that hurries every monster) and run out

## Monsters
- Mother Vesper — sees your flashlight, hears sprinting. Crouch and kill the light to hide.
- The Hollow Child — fast, but only moves while nobody is looking at it. Keep eyes on it.
- Warden Grimm — sleeps in the cellar; once released he hunts relentlessly and charges.

## Roadmap (next iterations)
Second story/map (v5) · more jump-scares · further UI polish.

All audio is generated procedurally (no sound files). three.js r128 is bundled in public/vendor.
