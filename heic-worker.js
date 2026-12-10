/* Decodes HEIC / HEIF images with libheif (WebAssembly) inside a Web Worker.
   Files are read locally; nothing is uploaded. libheif is LGPL-3.0: see /vendor/libheif/LICENSE. */
importScripts("/vendor/libheif/libheif.js");

let modulePromise = null;
const getModule = () => {
  if (!modulePromise) {
    modulePromise = fetch("/vendor/libheif/libheif.wasm")
      .then((response) => {
        if (!response.ok) throw new Error("The HEIC decoder could not be downloaded.");
        return response.arrayBuffer();
      })
      .then((wasmBinary) => self.libheif({ wasmBinary, print: () => {}, printErr: () => {} }))
      .catch((error) => {
        modulePromise = null;
        throw error;
      });
  }
  return modulePromise;
};

self.onmessage = async ({ data }) => {
  const { id, buffer, maxPixels } = data;
  let images = [];
  try {
    const heif = await getModule();
    const decoder = new heif.HeifDecoder();
    images = decoder.decode(new Uint8Array(buffer)) || [];
    if (!images.length) throw new Error("No image was found in this HEIC file.");
    const image = images.find((item) => item.is_primary()) || images[0];
    const width = image.get_width();
    const height = image.get_height();
    if (!width || !height) throw new Error("This HEIC image has no readable size.");
    if (maxPixels && width * height > maxPixels) throw new Error("Too many pixels to process safely in the browser.");
    const pixels = new Uint8ClampedArray(width * height * 4);
    const result = await new Promise((resolve, reject) => {
      image.display({ data: pixels, width, height }, (output) => (output ? resolve(output) : reject(new Error("This HEIC image could not be decoded."))));
    });
    const out = result.data.buffer;
    self.postMessage({ id, width, height, buffer: out }, [out]);
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : "This HEIC image could not be decoded." });
  } finally {
    for (const image of images) {
      try { image.free(); } catch { /* already released */ }
    }
  }
};
