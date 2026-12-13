# Refmix

[Open Refmix](https://catsony5-web.github.io/reference-map/) to map visual references by topic and compare images side by side. The header’s language selector switches the interface and samples between English, Korean, and Japanese.

## Explore the map

- Search for `bridge`, press **Enter**, then add `wood`. Results match every keyword. Suggestion counts show how many items would remain.
- Select a topic or filter by board, subject, form, material, light, color, architect, or period. **Gallery** shows the same results in a grid.
- Drag images to arrange them, drag empty space to pan, and scroll to zoom. Each filter combination has its own saved layout.
- **Unexpected match** finds shared details across subjects. **Random pair** draws from the current results. **My pair** compares two references you choose. Save comparison notes as Markdown.

## Add references

Choose **+ Add**.

| Source | Supported input |
| --- | --- |
| Images | JPEG, PNG, GIF, WebP, or AVIF files and folders, including locally synced Google Drive folders. |
| Pinterest · Instagram | Direct Pin, post, or Reel URLs pasted or imported from extracted JSON, CSV, TSV, HTML, or TXT files. Pinterest `pin_id` fields also work. |
| Design Map folder | A folder containing `설계 지도.html` and `이미지`. Matching images retain their topics and keywords. |

Social imports create link cards and leave media on the original site. Attach a local image later if needed. Refmix skips profile, board, and shortened URLs, plus duplicate files and links within a topic.

## Storage and privacy

Refmix stores images, metadata, and layouts in IndexedDB and local storage for this browser profile and site origin. It does not upload your collection or automatically sync accounts. **Clearing site data removes your library.** Keep separate copies of your originals.

## Run locally

Serve the repository root without a build step.

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Open [the local app](http://127.0.0.1:8000/).

## Optional Google Drive Picker

The picker is disabled by default. Follow the [Google Picker setup guide](https://developers.google.com/workspace/drive/picker/guides/web-picker-sample) to enable it.

1. Enable Google Picker API and Google Drive API in one Google Cloud project.
2. Authorize your JavaScript origin on a web OAuth client. Restrict the browser key to the APIs and websites listed in the guide.
3. In [drive.js](drive.js), set `clientId` (web client ID), `developerKey` (restricted browser key), and `appId` (project number). Never commit client secrets or access tokens.

Choosing Google Drive requests `drive.file` access to import selected images locally.

## Sample collection

The 20 sample images come from the Cleveland Museum of Art’s open-access collection. See [image credits and CC0 attribution](CREDITS.md) for individual works and sources.
