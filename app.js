(() => {
  const fileInput = document.getElementById("image-file");
  if (!fileInput) return;

  const dropZone = document.getElementById("drop-zone");
  const fileList = document.getElementById("file-list");
  const fileActions = document.getElementById("file-actions");
  const clearButton = document.getElementById("clear-files");
  const downloadAllButton = document.getElementById("download-all");
  const cleanButton = document.getElementById("clean-button");
  const statusMessage = document.getElementById("status-message");
  const qualityControl = document.getElementById("quality-control");
  const qualityInput = document.getElementById("quality");
  const qualityValue = document.getElementById("quality-value");
  const outputFormat = document.getElementById("output-format");
  const parser = window.ImageMetadataViewerParser;
  const heic = window.HeicSupport;
  const convertMode = document.getElementById("tool")?.dataset.mode === "convert";

  const maxBytes = 20 * 1024 * 1024;
  const maxPixels = 50_000_000;
  const maxFiles = 50;
  const nativeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  const heicTypes = new Set(["image/heic", "image/heif", "image/heic-sequence", "image/heif-sequence"]);
  const extensionTypes = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic", heif: "image/heif" };

  /** @type {{id:number,file:File,type:string,row:HTMLLIElement,url?:string,outName?:string,done?:boolean}[]} */
  let items = [];
  let nextId = 1;
  let busy = false;

  const formatBytes = (bytes) => bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

  const setStatus = (message, isError = false) => {
    statusMessage.textContent = message;
    statusMessage.classList.toggle("error", isError);
  };

  const detectType = (file) => {
    const type = (file.type || "").toLowerCase();
    if (nativeTypes.has(type) || heicTypes.has(type)) return heicTypes.has(type) ? "image/heic" : type;
    const extension = (file.name.split(".").pop() || "").toLowerCase();
    return extensionTypes[extension] || "";
  };

  const outputTypeFor = (type) => {
    if (convertMode) return outputFormat ? outputFormat.value : "image/jpeg";
    return type === "image/heic" || type === "image/heif" ? "image/jpeg" : type;
  };
  const shortLabel = (type) => (type === "image/jpeg" ? "JPG" : labelFor(type));
  const labelFor = (type) => ({ "image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WebP", "image/heic": "HEIC" }[type] || "Image");

  const element = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const summarise = (metadata) => {
    const { rows, blocks } = metadata;
    const findings = [];
    if (rows.has("GPS coordinates")) findings.push({ text: `GPS location ${rows.get("GPS coordinates")}`, risk: true });
    else if ([...rows.keys()].some((key) => key.startsWith("GPS"))) findings.push({ text: "GPS data", risk: true });
    const camera = [rows.get("Camera make"), rows.get("Camera model")].filter(Boolean).join(" ");
    if (camera) findings.push({ text: `Camera: ${camera}` });
    const taken = rows.get("Original date and time") || rows.get("Date and time");
    if (taken) findings.push({ text: `Taken: ${taken}` });
    if (rows.get("Lens model")) findings.push({ text: `Lens: ${rows.get("Lens model")}` });
    if (rows.get("Software")) findings.push({ text: `Software: ${rows.get("Software")}` });
    if (rows.get("Artist")) findings.push({ text: `Author: ${rows.get("Artist")}`, risk: true });
    for (const [key, value] of rows) {
      if (!key.startsWith("PNG: ")) continue;
      const text = String(value);
      findings.push({ text: `${key.slice(5)}: ${text.length > 48 ? `${text.slice(0, 48)}…` : text}` });
    }
    for (const block of blocks) {
      if (block === "EXIF" && findings.length) continue;
      if (block.startsWith("PNG") && [...rows.keys()].some((key) => key.startsWith("PNG: "))) continue;
      findings.push({ text: block });
    }
    return findings;
  };

  const renderFindings = (container, findings, emptyText) => {
    container.replaceChildren();
    if (!findings.length) {
      container.append(element("span", "chip chip-quiet", emptyText));
      return;
    }
    for (const finding of findings) {
      container.append(element("span", finding.risk ? "chip chip-risk" : "chip", finding.text));
    }
  };

  const inspectItem = async (item) => {
    const findings = item.row.querySelector(".file-findings");
    if (!parser) return;
    try {
      const metadata = parser.inspect(await item.file.arrayBuffer());
      renderFindings(findings, summarise(metadata), "No common metadata found");
    } catch {
      renderFindings(findings, [], item.type === "image/heic"
        ? "Metadata preview not available. It will still be removed."
        : "Metadata could not be previewed");
    }
  };

  const updateControls = () => {
    const hasItems = items.length > 0;
    fileList.hidden = !hasItems;
    fileActions.hidden = !hasItems;
    dropZone.classList.toggle("compact", hasItems);
    qualityControl.hidden = !items.some((item) => outputTypeFor(item.type) !== "image/png");
    const pending = items.filter((item) => !item.done).length;
    const finished = items.filter((item) => item.done).length;
    cleanButton.disabled = busy || pending === 0;
    if (convertMode) {
      const target = shortLabel(outputTypeFor("image/heic"));
      cleanButton.textContent = pending > 1 ? `Convert ${pending} photos to ${target}` : `Convert to ${target}`;
    } else {
      cleanButton.textContent = pending > 1 ? `Remove metadata from ${pending} photos` : "Remove metadata";
    }
    downloadAllButton.hidden = finished < 2;
  };

  const removeItem = (item) => {
    if (item.url) URL.revokeObjectURL(item.url);
    item.row.remove();
    items = items.filter((entry) => entry !== item);
    updateControls();
    if (!items.length) setStatus("");
  };

  const clearAll = () => {
    for (const item of items) if (item.url) URL.revokeObjectURL(item.url);
    items = [];
    fileList.replaceChildren();
    fileInput.value = "";
    updateControls();
    setStatus("");
  };

  const addFiles = (fileListLike) => {
    const files = [...(fileListLike || [])];
    if (!files.length) return;
    const problems = [];
    for (const file of files) {
      const type = detectType(file);
      if (items.length >= maxFiles) { problems.push(`Only ${maxFiles} photos can be cleaned at once.`); break; }
      if (!type) { problems.push(`${file.name}: not a ${convertMode ? "HEIC" : "JPEG, PNG, WebP or HEIC"} image.`); continue; }
      if (convertMode && type !== "image/heic") { problems.push(`${file.name} is already a ${labelFor(type)}, so it doesn’t need converting. To remove its metadata, use the metadata remover.`); continue; }
      if (file.size === 0) { problems.push(`${file.name}: the file is empty.`); continue; }
      if (file.size > maxBytes) { problems.push(`${file.name}: larger than 20 MB.`); continue; }

      const row = element("li", "file-row");
      const icon = element("div", "file-icon", labelFor(type).slice(0, 4).toUpperCase());
      icon.setAttribute("aria-hidden", "true");
      const details = element("div", "file-details");
      details.append(
        element("strong", "", file.name),
        element("span", "", `${formatBytes(file.size)} · ${labelFor(type)}${!convertMode && outputTypeFor(type) !== type ? " → saved as JPEG" : ""}`),
        element("div", "file-findings")
      );
      const actions = element("div", "file-row-actions");
      const remove = element("button", "text-button", "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${file.name}`);
      actions.append(remove);
      row.append(icon, details, actions);
      fileList.append(row);

      const item = { id: nextId++, file, type, row };
      remove.addEventListener("click", () => { if (!busy) removeItem(item); });
      items.push(item);
      inspectItem(item);
    }
    fileInput.value = "";
    updateControls();
    setStatus(problems.join(" "), problems.length > 0);
  };

  // Returns something drawable: a native ImageBitmap, or for HEIC in browsers without
  // native support, a canvas decoded by libheif (WebAssembly) in a worker.
  const openImage = async (item) => {
    try {
      return await createImageBitmap(item.file, { imageOrientation: "from-image" });
    } catch {
      if (item.type !== "image/heic") throw new Error("This image could not be opened.");
      if (!heic) throw new Error("This browser can’t open HEIC files. Export the photo as JPEG first.");
      return heic.toCanvas(item.file, maxPixels);
    }
  };

  const encode = async (item, quality) => {
    let bitmap;
    try {
      bitmap = await openImage(item);
      if (bitmap.width * bitmap.height > maxPixels) throw new Error("Too many pixels to process safely in the browser.");
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Your browser could not create an image canvas.");
      const outputType = outputTypeFor(item.type);
      if (outputType === "image/jpeg") {
        context.fillStyle = "#fff";
        context.fillRect(0, 0, canvas.width, canvas.height);
      }
      context.drawImage(bitmap, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, outputType, quality));
      if (!blob) throw new Error("Your browser could not create the cleaned image.");
      if (blob.type !== outputType) throw new Error(`Your browser cannot save ${labelFor(outputType)} images. Try another browser.`);
      return blob;
    } finally {
      if (bitmap && typeof bitmap.close === "function") bitmap.close();
    }
  };

  const verify = async (blob) => {
    if (!parser) return null;
    try {
      const { rows, blocks } = parser.inspect(await blob.arrayBuffer());
      const leftovers = [...blocks].filter((block) => block !== "ICC color profile");
      return leftovers.length || rows.size ? leftovers.join(", ") || "some fields" : "";
    } catch {
      return null;
    }
  };

  const triggerDownload = (item) => {
    const link = document.createElement("a");
    link.href = item.url;
    link.download = item.outName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const extensionFor = (type) => (type === "image/jpeg" ? "jpg" : type.split("/")[1]);

  cleanButton.addEventListener("click", async () => {
    const queue = items.filter((item) => !item.done);
    if (!queue.length || busy) return;
    busy = true;
    updateControls();
    fileInput.disabled = true;
    const quality = Number(qualityInput.value) / 100;
    let failures = 0;
    const cleaned = [];

    for (const [index, item] of queue.entries()) {
      const verb = convertMode ? "Converting" : "Cleaning";
      cleanButton.textContent = queue.length > 1 ? `${verb} ${index + 1} of ${queue.length}…` : `${verb} photo…`;
      const actions = item.row.querySelector(".file-row-actions");
      const findings = item.row.querySelector(".file-findings");
      try {
        const blob = await encode(item, quality);
        const outputType = outputTypeFor(item.type);
        item.url = URL.createObjectURL(blob);
        const baseName = item.file.name.replace(/\.[^.]+$/, "");
        item.outName = convertMode ? `${baseName}.${extensionFor(outputType)}` : `${baseName}-metadata-removed.${extensionFor(outputType)}`;
        item.done = true;
        const leftover = await verify(blob);
        const result = element("span", leftover ? "chip chip-risk" : "chip chip-ok",
          leftover === "" ? `✓ ${convertMode ? `Converted to ${shortLabel(outputType)}` : "Clean copy checked"}: no EXIF or GPS · ${formatBytes(blob.size)}`
            : leftover === null ? `✓ ${convertMode ? "Converted" : "Clean copy ready"} · ${formatBytes(blob.size)}`
              : `Check output: ${leftover} found`);
        findings.replaceChildren(result);
        const download = element("a", "download-link", "Download");
        download.href = item.url;
        download.download = item.outName;
        actions.replaceChildren(download);
        item.row.classList.add("done");
        cleaned.push(item);
      } catch (error) {
        failures += 1;
        findings.replaceChildren(element("span", "chip chip-risk", error instanceof Error ? error.message : "This image could not be processed."));
      }
    }

    busy = false;
    fileInput.disabled = false;
    updateControls();

    if (cleaned.length === 1) triggerDownload(cleaned[0]);
    const failText = failures ? ` ${failures} photo${failures > 1 ? "s" : ""} could not be ${convertMode ? "converted" : "cleaned"}.` : "";
    const copies = convertMode ? "converted photos" : "clean copies";
    if (cleaned.length === 1) setStatus(`Done. Your ${convertMode ? "converted photo" : "clean copy"} has downloaded and the original is unchanged.${failText}`, failures > 0);
    else if (cleaned.length > 1) setStatus(`Done. ${cleaned.length} ${copies} are ready. Download them individually or all at once.${failText}`, failures > 0);
    else setStatus(failText.trim(), true);
  });

  downloadAllButton.addEventListener("click", async () => {
    const ready = items.filter((item) => item.done && item.url);
    setStatus("Downloading… If your browser asks, allow multiple downloads.");
    for (const item of ready) {
      triggerDownload(item);
      await new Promise((resolve) => window.setTimeout(resolve, 350));
    }
  });

  fileInput.addEventListener("change", () => addFiles(fileInput.files));
  if (outputFormat) outputFormat.addEventListener("change", updateControls);
  clearButton.addEventListener("click", () => { if (!busy) clearAll(); });
  qualityInput.addEventListener("input", () => {
    qualityValue.value = `${qualityInput.value}%`;
    qualityValue.textContent = `${qualityInput.value}%`;
  });

  ["dragenter", "dragover"].forEach((eventName) => {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.add("dragging");
    });
  });
  ["dragleave", "drop"].forEach((eventName) => {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.remove("dragging");
    });
  });
  dropZone.addEventListener("drop", (event) => { if (!busy) addFiles(event.dataTransfer.files); });
})();
