# Image Metadata Remover

A dependency-free static image metadata remover. Host this folder on a static web host; the root `index.html` serves `/`, and each content page is an `index.html` inside its own directory. There is no build step, backend, or image upload endpoint.

## Supported formats

- **JPEG:** Re-encoded in the browser; output quality is adjustable and may affect image quality.
- **PNG:** Re-encoded as PNG, preserving image pixels losslessly.
- **WebP:** Supported when the browser can decode and export WebP; output is re-encoded and may affect image quality.
- **HEIC / HEIF:** Processed only when the browser can decode them (e.g. recent Safari); output is JPEG. Never uploaded or converted elsewhere.

The remover accepts multiple files (up to 50), lists the metadata found in each using the parser in `metadata-viewer.js` (exposed as `window.ImageMetadataViewerParser`), and re-parses each output to confirm no EXIF/GPS remains. Any page that includes the tool markup plus `metadata-viewer.js` and `app.js` gets a working tool; the format pages in `pages/` do this. The tool markup on the homepage sits between `<!-- TOOL:START -->` and `<!-- TOOL:END -->`; keep the format pages in sync if it changes.

The tool removes the original embedded metadata by drawing the image into a browser canvas and exporting a new image. This does not remove identifying details visible in the pixels. No remote fonts, processing libraries, or image-processing services are used. See `privacy/index.html` for the site privacy disclosure.

The photo metadata viewer is available at `/metadata-viewer/`. It reads JPEG, PNG, and WebP files locally and displays common EXIF fields while detecting selected metadata blocks. Its results are not a complete forensic inventory; unsupported and proprietary fields may not be shown.

Format-specific pages are in `pages/`, privacy guides are in `guides/`, and site privacy/limitations are in `privacy/index.html`. The root `favicon.ico`, `robots.txt`, and `sitemap.xml` are referenced for the production domain. Page canonical URLs use `https://imagemetadataremover.tools/`; publish the folder at that domain or update those URLs before launch.
