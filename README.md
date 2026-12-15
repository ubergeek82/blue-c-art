# Blue C Art — Thailand mural map

Live site: https://ubergeek82.github.io/blue-c-art/

## Publishing a new version

1. Export the new self-contained HTML (e.g. `Blue_C_Art_Map_V57.html`).
2. Build the optimized site (macOS, no installs needed):

   ```
   python3 tools/build_site.py ~/Downloads/Blue_C_Art_Map_V57.html
   ```

   This extracts the embedded photos into `images/display/` (page-sized) and
   `images/full/` (viewer-sized), adds lazy loading, and rewrites `index.html`.
3. Commit and push:

   ```
   git add -A && git commit -m "Update to V57" && git push
   ```

GitHub Pages redeploys within a minute or two.
