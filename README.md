# Anime Galaxy

**Your Obsidian vault as an anime-style galaxy, in a tab.** Your best-linked note is the great sun in the middle. Smaller suns circle it with planets of their own, and all your other notes are stars. Click any of them to open the note.

![The whole galaxy: a white hole throws out two planets that the black hole swallowed](images/galaxy.jpg)

- **See the shape of your vault.** Linked notes pull together, and each folder has its own star colour.
- **Find what you forgot.** Leave it alone and it wanders from note to note: recent ones, the most opened, the best linked, and ones you have not touched for ages.
- **Watch it live.** Notes light up as you open and edit them. If you use AI agents such as Claude Code or Codex, you can see which notes they read and write, as they do it.
- **It moves.** Planets circle their suns, and the suns circle the great one. A black hole travels with them. Now and then it swallows a few planets, and a white hole throws them out again like shooting stars. Your notes are never touched by this.
- **40 planets.** Twenty hand-drawn worlds in two colourings each. Everything is drawn by code, with no image files.
- **Private.** Nothing leaves your computer. See [Privacy](#privacy).

*The screenshots use an invented vault.*

## Install

You need Obsidian 1.8.7 or newer.

1. Download [**anime-galaxy.zip**](https://github.com/aaryan-aistrike/anime-galaxy-obsidian/releases/latest/download/anime-galaxy.zip) and unzip it. You get a folder called `anime-galaxy`.
2. Put the whole folder into your vault, here: `YourVault/.obsidian/plugins/anime-galaxy`
   - `.obsidian` is a hidden folder. On a Mac, press `Cmd + Shift + .` in Finder to see it. On Windows, turn on **View → Show → Hidden items**.
   - Or let Obsidian open it for you: **Settings → Community plugins**, then the folder icon next to *Installed plugins*.
   - If there is no `plugins` folder yet, make one.
3. In Obsidian, open **Settings → Community plugins**. If it asks, turn on community plugins.
4. Click the refresh icon next to *Installed plugins*, then turn on **Anime Galaxy**.
5. Click the orbit icon in the left bar.

The first time, it works out where every note belongs. That takes a few seconds, or up to half a minute for a very big vault. After that it opens straight away, and the galaxy keeps its shape.

**To update:** download the new zip, replace `main.js`, `manifest.json` and `styles.css` in the plugin's folder, then turn the plugin off and on.
**To remove:** uninstall it in *Community plugins*. Your notes are never changed.

If you use git, this does steps 1 and 2 in one go:

```bash
git clone https://github.com/aaryan-aistrike/anime-galaxy-obsidian.git "/path/to/YourVault/.obsidian/plugins/anime-galaxy"
```

## Use

| To do this | Do that |
|---|---|
| Turn the galaxy | Drag |
| Zoom | Scroll, or pinch |
| See a note's name and links | Point at it |
| Open a note | Click it (`Cmd`/`Ctrl` + click for a new tab) |
| More choices | Right-click it |
| Fly to a note | The magnifying glass at the top of the tab |
| Back to the whole galaxy | Double-click empty sky, or the house at the top |
| Full screen | The frame at the top |
| Start or stop the tour | **Wander** |

![Flying to a note shows its links and neighbours](images/fly-to-a-note.jpg)

You can keep it next to your writing, in a sidebar, or in a window of its own on a second screen. It stops drawing whenever it is hidden, so it does not slow anything down in the background.

![The galaxy beside an open note, during a visit to the black hole](images/beside-a-note.jpg)

**Commands** (press `Cmd`/`Ctrl` + `P`, and give them hotkeys if you like): *Open the galaxy*, *Open the galaxy in its own window*, *Fly to a note*, *Show the open note in the galaxy*, *Start or stop Wander*, *Play a short demo*, *Work out the shape of the galaxy again*.

### What you are looking at

| In the sky | In your vault |
|---|---|
| The great sun | Your best-linked note |
| Smaller sun | One of the next six best-linked notes (suns have at least 12 links) |
| Planet | A well-linked note (at least 5 links). It circles a sun near it |
| Star | Any other note, in the colour of its top folder |
| Planet with a ring | Changed in the last 7 days |
| Comet | You or an agent went from one note to another |
| One ring spreading out | A note was opened |
| Three rings | A note was edited |
| Starburst | A new note was created |
| Black hole and white hole | Nothing: they are only there for fun |

![A new note appears](images/new-note.jpg)

## Watching AI agents

The galaxy can show which notes AI agents read and write, live and in a colour for each agent. The easiest way is the [Agent Pulse](https://github.com/yigityildiz0/obsidian-agent-pulse) plugin, which records what agents do. Once it is set up, this works by itself.

![Claude moves from one note to the next](images/agent-activity.jpg)

You can also connect your own tool. Have it add one line of JSON per note to `.agent-pulse/events.jsonl` inside the vault:

```json
{"ts": 1767225600000, "agent": "claude", "op": "read", "path": "Books/Dune.md"}
```

- `ts`: the time in milliseconds
- `agent`: any short name
- `op`: `read`, `write` or `create`
- `path`: the note's path inside the vault

New lines show up within half a second. This part works on computers only, not on phones or tablets.

## Settings

![The settings page](images/settings.jpg)

- **Orbits** and **Orbit speed:** how fast everything circles. Turned off, every sun and planet stays where its note is.
- **Black hole:** turn it off for a quieter sky.
- **Wander:** the tour, and how long to wait before it starts.
- **Link brightness:** how strongly the lines between notes show.
- **Open a clicked note:** in a new tab, or beside the galaxy.
- **Folders to leave out:** for templates, archives and the like.
- **Fly to activity**, **Show what I do**, **Show AI agents:** what the camera follows and what lights up.
- **Agent log** and **Agent names:** where the agent activity is read from, and what to call each agent.

If your system is set to reduce motion, nothing circles, there is no black hole, and the galaxy does not wander or fly by itself.

## Privacy

- It reads note names, folders, links and dates. It does not read what is inside your notes.
- It never uses the network. There are no accounts, no tracking and no downloads.
- It never changes your notes. It writes only inside its own plugin folder: `places.json` (where each note sits), `touches.json` (how often notes were opened) and `data.json` (your settings). `places.json` and `touches.json` contain the names of your notes, so **leave those two out if you pass your copy of the folder on.**

## Good to know

- **Tested** with Obsidian 1.12.7 and 1.8.10 on desktop, and with vaults of up to 10,000 notes. Phones and tablets have only been tried in Obsidian's mobile preview, not on a real device.
- **Coming from the [Mindscape](https://github.com/yigityildiz0/obsidian-mindscape) plugin?** The first time it runs, Anime Galaxy copies the note positions Mindscape has saved, so your galaxy keeps its shape. It does not need Mindscape.
- **Slow computer?** It aims for 60 pictures a second. When it cannot keep up, it goes to a steady 30 and then lowers its sharpness, and tries again later. A smaller tab also helps.
- **Don't like the shape?** Run *Work out the shape of the galaxy again*.
- **Not in the plugin list?** Check that `main.js` and `manifest.json` sit directly in `.obsidian/plugins/anime-galaxy`, not one folder deeper, then restart Obsidian.

## What is new

**1.3.1**

- Planets circle their suns, and the suns circle one great sun.
- A black hole that swallows planets, and a white hole that gives them back.
- Stars and links are drawn by the graphics chip, so it runs more smoothly.
- New settings: *Orbits*, *Orbit speed* and *Black hole*.

**1.0.0:** the first version.

## For developers

`main.js` is the source, in plain JavaScript. There is no build step: edit it, then turn the plugin off and on. Stars, links, trails and the black hole are drawn with WebGL, and everything else on a 2D canvas. Without WebGL it draws it all on the canvas. It uses no libraries.

## Thanks

The idea of a wandering tour comes from Mindscape, and the activity log format from Agent Pulse, both by Yiğit Yıldız. This is a separate project and is not connected to them or to Obsidian.

## Licence

[MIT](LICENSE). Use it, change it and share it.
