# Image Metadata Remover

**🔗 [imagemetadataremover.tools](https://imagemetadataremover.tools/)**

A free, browser-based tool that shows and removes EXIF data, GPS location and other hidden metadata from photos before you share them. Photos are processed entirely in your browser and never uploaded.

![Image Metadata Remover finding GPS location in a photo, then confirming the clean copy has no EXIF or GPS data](images/guides/remove-location-tool.webp)

## Why

Phones and cameras save hidden details inside photos: the exact GPS coordinates of where a photo was taken, the date and time, the device model and more. Share the original file and anyone can read them. Most metadata removers either upload your photo to a server or strip the data without showing you what was there. This one does neither.

## Features

- **See before you remove:** lists the GPS coordinates, camera, date taken, lens, software, and XMP, IPTC or PNG text data in each photo
- **Verified output:** re-checks every clean copy to confirm no EXIF or GPS data remains
- **No upload:** all processing happens locally in the browser, with no server, account or sign-up
- **Batch processing:** clean up to 50 photos at once
- **Formats:** JPEG, PNG, WebP and iPhone HEIC in any modern browser; HEIC is saved as JPEG
- **[HEIC to JPG converter](https://imagemetadataremover.tools/heic-to-jpg/):** convert iPhone photos to JPG or PNG without uploading them
- **Lossless PNG output**, plus adjustable quality for JPEG and WebP
- **Correct orientation:** rotation is applied to the pixels, so photos don't end up sideways
- **AI image privacy:** removes prompts and workflow data that AI generators store in PNG files
- **[Metadata viewer](https://imagemetadataremover.tools/metadata-viewer/):** inspect a photo's metadata without changing it
- **Originals untouched:** you always download a separate clean copy

## Guides

- [How to remove location data from photos](https://imagemetadataremover.tools/guides/remove-location-from-photos/) (iPhone, Android, Windows, Mac)
- [Do WhatsApp, Instagram and Facebook remove photo metadata?](https://imagemetadataremover.tools/guides/social-media-metadata/)
- [How to check what metadata is in a photo](https://imagemetadataremover.tools/guides/check-photo-metadata/)
- [What is EXIF data?](https://imagemetadataremover.tools/guides/what-is-exif-data/)
- [Selling online? Check your photos first](https://imagemetadataremover.tools/guides/marketplace-photo-privacy/)
- [Is it safe to remove EXIF data?](https://imagemetadataremover.tools/guides/is-it-safe-to-remove-exif/)

## How it works

The tool decodes each image in the browser, draws it onto a canvas and exports a brand-new file. Only the pixels are carried over, so the original EXIF, GPS, XMP, IPTC, text chunks and embedded thumbnails are left behind. Removing metadata does not hide identifying details that are *visible* in the picture, such as street signs or faces.

| Format | Output |
| --- | --- |
| JPEG | Re-encoded JPEG; quality adjustable (default 92%) |
| PNG | Lossless PNG; pixels and transparency preserved |
| WebP | Re-encoded WebP, where the browser can save WebP |
| HEIC / HEIF | JPEG; decoded natively where supported (Safari), otherwise by libheif (WebAssembly) on-device |

See the [privacy page](https://imagemetadataremover.tools/privacy/) for full details and limitations, including the analytics the site uses.

## Development

A dependency-free static site with no build step, backend or upload endpoint. Host the folder on any static web host: the root `index.html` serves `/`, and each content page is an `index.html` inside its own directory.

- `app.js`: the remover. It accepts multiple files, lists the metadata found in each using the parser in `metadata-viewer.js` (exposed as `window.ImageMetadataViewerParser`), and re-parses each output to confirm no EXIF/GPS remains.
- `metadata-viewer.js`: the JPEG / PNG / WebP metadata parser and the `/metadata-viewer/` page logic. It shows common fields and detects selected metadata blocks; it is not a complete forensic inventory.
- `heic.js` + `heic-worker.js`: lazy-loaded HEIC decoding with [libheif](https://github.com/strukturag/libheif) compiled to WebAssembly (`vendor/libheif/`, from the [libheif-js](https://github.com/catdad-experiments/libheif-js) npm package v1.23.7, LGPL-3.0; see `vendor/libheif/LICENSE`). Used when the browser can't decode HEIC natively.
- `heic-to-jpg/`: the HEIC to JPG converter, which is the same tool in convert mode (`data-mode="convert"` on `#tool`).
- `pages/`: format-specific landing pages (JPEG, PNG, WebP, HEIC), each with the working tool embedded.
- `guides/`: privacy guides. Their images are in `images/guides/`.
- `privacy/`: privacy and limitations disclosure.

Any page that includes the tool markup plus `metadata-viewer.js` and `app.js` gets a working tool. The tool markup on the homepage sits between `<!-- TOOL:START -->` and `<!-- TOOL:END -->`; keep the format pages in sync if it changes.

Canonical URLs, `robots.txt` and `sitemap.xml` point at `https://imagemetadataremover.tools/`. Update them if you deploy to another domain.
