# Open a run bundle

A **run bundle** is a folder `<run>.pkt/`, or the same folder zipped as `<run>.pkt.zip`. It holds
a `manifest.json` and the tables and arrays of one model run. The manifest records what produced
the run (PhosKinTime version and commit, configuration hash) and the sha256 of every file. See
[Bundle schema](../reference/bundle-schema.md).

## Where bundles come from

From PhosKinTime 0.7.0, every `phoskintime run` writes `<run folder>/<name>.pkt.zip`. For a finished
run folder:

```bash
phoskintime bundle create <run folder> --zip
phoskintime bundle verify <bundle.pkt.zip>
```

Inputs up to 50 MB are copied into the bundle: do not share a bundle made from data that must stay
private. Experiment bundles (`.pke.zip`) cannot be opened yet.

## Ways to open

- Drag and drop zips or folders onto the window. Several at once are fine.
- **Open zip…** or **Open folder…** on the start screen.
- The **Open** menu in the top bar, or the command palette.

Each open bundle appears as a chip in the top bar. Click a chip to make it the active run, **×**
to close it.

## What is checked

| Check | Outcome |
|---|---|
| `manifest.json` present and valid for its schema version | otherwise the bundle is refused with a message |
| Schema version | 1.0, 1.1 and 1.2 load; a newer 1.x is checked as 1.2 and loads with a notice; 2.0 and newer are refused |
| protwise bundles | legacy: checked against a draft written by this project, and marked **DRAFT** |
| sha256 and size of every listed file | otherwise **refused**, naming the files |
| every table's columns, dtypes and nulls; every contract table present or declared missing; parameter and state order | otherwise **refused** |
| Tables and columns each panel needs | panels that lack data say **Not available** and why |

A refused bundle can be opened with **Open unverified**. A red banner then stays on screen and every
export says UNVERIFIED. Do this only to find out what is wrong with it.

## Your data stays local

Files are read inside your browser tab. Nothing is uploaded. The page's security policy blocks
network access except to its own files and to an engine on your own machine that you connect to.
