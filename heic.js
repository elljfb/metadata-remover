/* Main-thread helper for HEIC / HEIF decoding. The decoder (heic-worker.js + libheif WebAssembly)
   is only downloaded the first time a HEIC file needs it. */
(() => {
  const heicTypes = new Set(["image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence"]);
  let worker = null;
  let nextId = 1;
  const pending = new Map();

  const isHeic = (file) => heicTypes.has((file.type || "").toLowerCase()) || /\.(heic|heif)$/i.test(file.name || "");

  const failAll = (message) => {
    for (const { reject } of pending.values()) reject(new Error(message));
    pending.clear();
  };

  const getWorker = () => {
    if (worker) return worker;
    worker = new Worker("/heic-worker.js");
    worker.onmessage = ({ data }) => {
      const job = pending.get(data.id);
      if (!job) return;
      pending.delete(data.id);
      if (data.error) job.reject(new Error(data.error));
      else job.resolve(data);
    };
    worker.onerror = (event) => {
      event.preventDefault();
      failAll("The HEIC decoder could not be loaded. Check your connection and try again.");
      worker.terminate();
      worker = null;
    };
    return worker;
  };

  /** Decodes a HEIC file into ImageData (EXIF orientation / rotation already applied). */
  const decode = async (file, maxPixels = 50_000_000) => {
    const buffer = await file.arrayBuffer();
    const id = nextId++;
    const result = await new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      getWorker().postMessage({ id, buffer, maxPixels }, [buffer]);
    });
    return new ImageData(new Uint8ClampedArray(result.buffer), result.width, result.height);
  };

  /** Decodes a HEIC file onto a new canvas. */
  const toCanvas = async (file, maxPixels) => {
    const image = await decode(file, maxPixels);
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not create an image canvas.");
    context.putImageData(image, 0, 0);
    return canvas;
  };

  window.HeicSupport = Object.freeze({ isHeic, decode, toCanvas });
})();
