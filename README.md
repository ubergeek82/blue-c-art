# Blue C Art — Thailand mural map

**Live site:** https://ubergeek82.github.io/blue-c-art/
**Previews of other branches:** https://ubergeek82.github.io/blue-c-art/preview/

A portfolio with an interactive map of murals across Thailand, plus Home
Murals and Portraits galleries. It's a static site hosted free on GitHub
Pages. There's no server, no database and no build tooling to install:
plain HTML, CSS and JavaScript that modern browsers run directly.

---

## How it works

```
 Self-contained export          tools/build_site.py            this repo (main or a branch)
 Blue_C_Art_Map_V57.html  ──▶   reads content, splits   ──▶    data/content.json   (words, links, pins)
 (66 MB, photos embedded)       out + resizes photos           images/             (photos, 3 sizes)
                                                               index.html, css/, js/  (the design)
                                                                        │
                                                                        │ git push
                                                                        ▼
 GitHub Pages serves      ◀──   gh-pages branch         ◀──   GitHub Action
 the gh-pages branch            (built automatically)          .github/workflows/deploy.yml
```

The site is split into **content** and **design**, so either can change
without touching the other:

| Layer | Files | Changed by |
|---|---|---|
| Content | `data/content.json`, `images/` | The build script (from your export), or editing `content.json` by hand |
| Design | `index.html`, `css/styles.css`, `js/*.js` | Editing the code. The build script never touches these. |

### 1. The build script turns your export into content

`tools/build_site.py` reads the self-contained HTML export and:

- **Pulls every photo out** into its own file, named by its contents
  (identical photos are stored once). It saves three sizes using macOS's
  built-in `sips`:
  - `images/thumb/`: 320px, for small thumbnails (location list, photo strips).
  - `images/display/`: 960px, for the page (project photos, galleries).
  - `images/full/`: 1800px, loaded only in the full-screen viewer.
- **Reads the content** and writes it to `data/content.json`:
  - the logo, tagline and contact details
  - the intro text
  - all map projects (title, area, photos, address, notes, links and pin coordinates)
  - the two galleries
  - the footer and the legal pages

  It also records each photo's size so the page can reserve the right
  space before photos load, which stops the layout jumping around.

If a future export is laid out differently and the script can't find
something, it stops with an error naming what's missing. In that case the
site isn't changed.

### 2. The page renders the content

`index.html` is a page shell. It holds the header, footer, dialogs, and
`<template>` elements describing one list row, one project panel and one
gallery tile. On load, `js/main.js` fetches `data/content.json` and fills
the templates in.

| File | What it does |
|---|---|
| `js/main.js` | Loads the content, fills in the header, stats and footer, and switches views |
| `js/router.js` | Links for every view and project: `#/`, `#/project/rawai`, `#/home-murals`, `#/portraits`. Back/forward and sharing links work. |
| `js/explorer.js` | The map view's side panel: search, the location list, and the project detail panel |
| `js/map.js` | The Leaflet map: numbered pins (dashed when approximate), clustering where pins crowd together, highlighting and flying to the selected pin |
| `js/lightbox.js` | Full-screen photo viewer: arrow keys, swipe, a thumbnail strip, and the full-size photo loading behind the page-sized one |
| `js/gallery.js` | Home Murals and Portraits masonry grids |
| `js/dialogs.js` | The "Commission a mural" contact sheet (call, LINE, email, copy buttons) and the legal pages |
| `js/dom.js` | Small shared helpers |

`css/styles.css` is organised with **cascade layers**:
`tokens → reset → base → layout → components → vendor → utilities`.
All colours, spacing, type sizes and shadows are **design tokens** (CSS
variables) at the top. To change the palette, edit the `:root` block under
`@layer tokens`; everything else follows.

The design also uses these browser features:
- container queries, so the side panel adapts to its own width
- `:has()`
- `color-mix()`
- fluid `clamp()` type sizes
- View Transitions between views
- native `<dialog>`

Motion is turned off for visitors who ask their system for reduced motion.

Third-party code is limited to **Leaflet** and **Leaflet.markercluster**,
loaded from jsDelivr with integrity hashes (the browser refuses a tampered
copy). Map tiles come from **Esri**. No fonts, analytics or trackers are
loaded, which matches the privacy policy.

### 3. The GitHub Action publishes every branch

Each push runs `.github/workflows/deploy.yml`, which copies the site into the
`gh-pages` branch. GitHub Pages serves that branch.

| You do this | You get this |
|---|---|
| Push to `main` | The **live site** updates at the root URL |
| Push to any other branch, e.g. `v57-test` | A **preview** at `/preview/v57-test/` |
| Delete a branch | Its preview is removed |

Things to know:
- Branch names become folder names in lowercase, with spaces and symbols
  turned into dashes. `Feature/New Map` becomes `/preview/feature-new-map/`.
- Previews are hidden from search engines. The live site isn't.
- `/preview/` shows a list of all current previews.
- `gh-pages` is rebuilt as a single commit on each deploy, so the repo
  doesn't grow with every push. **Never edit `gh-pages` by hand.** It's
  overwritten on every deploy.
- Only site files are published. `tools/`, `.github/`, `README.md` and
  `.gitignore` are left out.

---

## Everyday tasks

All commands run in Terminal from the repo folder:

```
cd ~/Projects/blue-c-art
```

### Publish new content from an export

```
git checkout main
python3 tools/build_site.py ~/Downloads/Blue_C_Art_Map_V57.html
git add -A && git commit -m "Update content to V57" && git push
```

### Small text fixes without a new export

Edit `data/content.json` directly. For example, change a project's
`"title"`, `"location"` or `"links"`. Then commit and push. Running the
build script again later replaces these edits with whatever is in that
export.

### Try something out without touching the live site

```
git checkout -b my-idea
# …make changes (new export, design tweaks)…
git add -A && git commit -m "Try my idea" && git push -u origin my-idea
```

The preview is at https://ubergeek82.github.io/blue-c-art/preview/my-idea/
about a minute later. Push again to update it.

### Make a preview live

```
git checkout main
git merge my-idea
git push
git branch -d my-idea
git push origin --delete my-idea
```

### Throw a preview away

```
git checkout main
git branch -D my-idea
git push origin --delete my-idea
```

### Look at the site on your own computer

```
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly as a file
won't work, because browsers block it from loading `content.json`. If your
changes don't show, hard-refresh with Cmd+Shift+R.

### Check on a deploy

Run `gh run list`, or open the **Actions** tab on GitHub. A green tick means it
published; Pages then takes about a minute to update. If a run fails, click
into it to see the error.

---

## Repo layout

| Path | What it is |
|---|---|
| `index.html` | Page shell and `<template>`s. Edit for structural design changes. |
| `css/styles.css` | All styling. Design tokens are at the top. |
| `js/` | Behaviour: map, list, viewer, routing, dialogs (see the table above). |
| `data/content.json` | All words, links, map pins and photo lists. Written by the build script; can be edited by hand. |
| `images/thumb/`, `images/display/`, `images/full/` | Photos in three sizes, written by the build script. Rebuilt from scratch on each run. |
| `tools/build_site.py` | Export → content + photos. Photo sizes and quality are set near the top. |
| `.github/workflows/deploy.yml` | Publishes `main` and the branch previews. |
| `.nojekyll` | Tells GitHub Pages to serve files as-is. |

## Settings and limits

- **GitHub Pages source:** Settings → Pages → *Deploy from a branch* →
  `gh-pages` / `(root)`. If this is changed, deploys keep running but the
  site stops updating.
- **Site size cap:** GitHub Pages allows about 1 GB. Each preview adds a
  copy of the photos (about 58 MB), so roughly 15 previews fit alongside
  the live site. Delete branches you're finished with.
- **Repo must stay public:** free GitHub accounts can only use Pages on
  public repositories.
- **Browser support:** current Chrome, Safari, Firefox and Edge. Older
  browsers still get a working site, just without some effects (view
  transitions, for example).
- **Map tiles and Leaflet** load from Esri and jsDelivr. If they can't load,
  the location list, photos and Google Maps links still work.
