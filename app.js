/**
 * Trade Show ID Signs — CSV + logo → print-ready pages (11×17 and other sizes).
 */

/** w/h = portrait physical dimensions; print uses CSS @page width then height. */
const POSITION_OPTIONS = [
  { value: "1", label: "1 — Header left" },
  { value: "2", label: "2 — Header center" },
  { value: "3", label: "3 — Header right" },
  { value: "4", label: "4 — Footer left" },
  { value: "5", label: "5 — Footer center" },
  { value: "6", label: "6 — Footer right" },
];

const PAPER = {
  "11x17": { w: "11in", h: "17in", print: "11in 17in" },
  "8.5x11": { w: "8.5in", h: "11in", print: "8.5in 11in" },
  "8.5x14": { w: "8.5in", h: "14in", print: "8.5in 14in" },
  a4: { w: "210mm", h: "297mm", print: "A4" },
  a3: { w: "297mm", h: "420mm", print: "A3" },
};

/** Preset stacks when not using a single installed/uploaded face. */
const FONT_STACKS = [
  { label: "System UI (Segoe / Roboto)", stack: 'system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, "Helvetica Neue", sans-serif' },
  { label: "Arial / Helvetica", stack: "Arial, Helvetica, sans-serif" },
  { label: "Verdana / Geneva", stack: "Verdana, Geneva, sans-serif" },
  { label: "Tahoma", stack: "Tahoma, Geneva, sans-serif" },
  { label: "Trebuchet MS", stack: '"Trebuchet MS", Lucida Grande, sans-serif' },
  { label: "Georgia (serif)", stack: 'Georgia, "Times New Roman", Times, serif' },
  { label: "Times New Roman (serif)", stack: '"Times New Roman", Times, serif' },
  { label: "Palatino (serif)", stack: 'Palatino, "Palatino Linotype", "Book Antiqua", Georgia, serif' },
  { label: "Garamond (serif)", stack: 'Garamond, "Palatino Linotype", "Times New Roman", serif' },
  { label: "Courier New (mono)", stack: '"Courier New", Courier, monospace' },
  { label: "Consolas (mono)", stack: 'Consolas, "Courier New", monospace' },
  { label: "Impact (display)", stack: "Impact, Haettenschweiler, Arial Narrow Bold, sans-serif" },
];

/** Families from queryLocalFonts() after user clicks “List fonts…”. */
let systemFontFamilies = [];

/** User-uploaded fonts: { id, label, cssFamily, blobUrl }. */
const customFonts = [];
let customFontIdSeq = 0;

let logoObjectUrl = null; // default company logo
let exhibitors = [];
let logoMarkup = ""; // default company logo markup (used as fallback)

let eventLogoObjectUrl = null;
let eventLogoMarkup = "";

/** Track all custom font blob URLs so we can revoke them on unload/reset. */
const activeBlobUrls = new Set();

/** Safety limits for uploaded files (protects against huge CSVs or malicious uploads). */
const MAX_CSV_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_LOGO_SIZE = 10 * 1024 * 1024; // 10 MB
const MAX_FONT_SIZE = 5 * 1024 * 1024; // 5 MB per font

const $ = (id) => document.getElementById(id);

/** 11×17 landscape: fixed bands, bleed inset, logo & booth physical sizes. */
function useFixedLandscapeTabloid() {
  const landscape = document.querySelector('input[name="orientation"]:checked')?.value === "landscape";
  return Boolean(landscape && $("paperSize")?.value === "11x17");
}

function syncLandscapePaperOptions() {
  const landscape = document.querySelector('input[name="orientation"]:checked')?.value === "landscape";
  const sel = $("paperSize");
  if (!sel) return;
  sel.querySelectorAll("option").forEach((opt) => {
    opt.disabled = Boolean(landscape && opt.value !== "11x17");
  });
  if (landscape && sel.value !== "11x17") {
    sel.value = "11x17";
  }
}

function toggleLayoutModeUI() {
  const wrap = $("layoutFlexibleSliders");
  if (wrap) wrap.hidden = useFixedLandscapeTabloid();
}

function syncLayoutFromPaperOrientation() {
  syncLandscapePaperOptions();
  updatePaperCSS();
  applyGlobalLayoutVars();
  toggleLayoutModeUI();
  if (exhibitors.length) renderSignPages();
}

function parseCSV(text) {
  const rows = [];
  let i = 0;
  const n = text.length;

  function readRow() {
    const row = [];
    let field = "";
    let inQuotes = false;
    while (i < n) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          inQuotes = false;
          i++;
          continue;
        }
        field += c;
        i++;
        continue;
      }
      if (c === '"') {
        inQuotes = true;
        i++;
        continue;
      }
      if (c === ",") {
        row.push(field);
        field = "";
        i++;
        continue;
      }
      if (c === "\r") {
        i++;
        continue;
      }
      if (c === "\n") {
        i++;
        row.push(field);
        return row;
      }
      field += c;
      i++;
    }
    if (field.length || row.length) row.push(field);
    return row.length ? row : null;
  }

  while (i < n) {
    const row = readRow();
    if (row && row.some((cell) => String(cell).trim() !== "")) rows.push(row);
  }
  return rows;
}

function normalizeHeader(h) {
  return String(h || "")
    .trim()
    .toLowerCase()
    .replace(/[\s_\-]/g, "");
}

function mapColumns(headers) {
  const idx = {};
  headers.forEach((h, col) => {
    idx[normalizeHeader(h)] = col;
  });
  const companyKeys = ["companyname", "company", "name", "exhibitor", "organization"];
  const boothKeys = ["boothnumber", "booth", "boothno", "stand", "standnumber"];
  let companyCol = -1;
  let boothCol = -1;
  for (const k of companyKeys) {
    if (idx[k] !== undefined) {
      companyCol = idx[k];
      break;
    }
  }
  for (const k of boothKeys) {
    if (idx[k] !== undefined) {
      boothCol = idx[k];
      break;
    }
  }
  return { companyCol, boothCol };
}

function setCSSVar(name, value) {
  document.documentElement.style.setProperty(name, value);
}

function updatePaperCSS() {
  const sizeKey = $("paperSize").value;
  const landscape = document.querySelector('input[name="orientation"]:checked').value === "landscape";
  const spec = PAPER[sizeKey];
  const w = landscape ? spec.h : spec.w;
  const h = landscape ? spec.w : spec.h;
  setCSSVar("--paper-w", w);
  setCSSVar("--paper-h", h);

  let style = document.getElementById("dynamic-print-page");
  if (!style) {
    style = document.createElement("style");
    style.id = "dynamic-print-page";
    document.head.appendChild(style);
  }

  let pageSizeDecl;
  if (spec.print === "A4" || spec.print === "A3") {
    pageSizeDecl = landscape ? `${spec.print} landscape` : `${spec.print} portrait`;
  } else {
    const [pw, ph] = spec.print.split(/\s+/);
    pageSizeDecl = landscape ? `${ph} ${pw}` : `${pw} ${ph}`;
  }
  style.textContent = `@media print { @page { size: ${pageSizeDecl}; margin: 0; } }`;
}

function updateSliderLabels() {
  $("logoScaleVal").textContent = `${$("logoScale").value}%`;
  $("companyFontMaxVal").textContent = `${$("companyFontMax").value} pt`;
  $("companyFontMinVal").textContent = `${$("companyFontMin").value} pt`;
  $("boothFontVal").textContent = `${$("boothFont").value} pt`;
  $("pagePadVal").textContent = `${$("pagePad").value} in`;
  $("logoMaxSideVal").textContent = `${$("logoMaxSide").value} in`;
  $("eventBannerMaxHeightVal").textContent = `${$("eventBannerMaxHeight").value} in`;
  $("bodyTextOffsetVal").textContent = `${$("bodyTextOffset").value} in`;
  $("centerBandMarginVal").textContent = `${$("centerBandMargin").value} in`;
  $("accessoryGapVal").textContent = `${$("accessoryGap").value} in`;
}

function quoteCSSFamily(name) {
  const esc = String(name).replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  return `"${esc}", system-ui, -apple-system, "Segoe UI", sans-serif`;
}

/** Map select value to a full font-family list for CSS. */
function fontSelectValueToStack(value) {
  if (!value) return FONT_STACKS[0].stack;
  if (value.startsWith("b:")) {
    const i = parseInt(value.slice(2), 10);
    return FONT_STACKS[Number.isFinite(i) && i >= 0 && i < FONT_STACKS.length ? i : 0].stack;
  }
  if (value.startsWith("l:")) {
    try {
      const fam = decodeURIComponent(value.slice(2));
      return quoteCSSFamily(fam);
    } catch {
      return FONT_STACKS[0].stack;
    }
  }
  if (value.startsWith("c:")) {
    const id = value.slice(2);
    const c = customFonts.find((x) => x.id === id);
    return c ? quoteCSSFamily(c.cssFamily) : FONT_STACKS[0].stack;
  }
  const legacy = parseInt(value, 10);
  if (Number.isFinite(legacy) && legacy >= 0 && legacy < FONT_STACKS.length) {
    return FONT_STACKS[legacy].stack;
  }
  return FONT_STACKS[0].stack;
}

function populateFontSelect(selectEl, preferredValue) {
  selectEl.innerHTML = "";
  const mkOg = (label) => {
    const og = document.createElement("optgroup");
    og.label = label;
    return og;
  };

  const ogP = mkOg("Preset stacks");
  FONT_STACKS.forEach((f, i) => {
    const o = document.createElement("option");
    o.value = `b:${i}`;
    o.textContent = f.label;
    ogP.appendChild(o);
  });
  selectEl.appendChild(ogP);

  if (systemFontFamilies.length) {
    const ogS = mkOg("This computer");
    systemFontFamilies.forEach((fam) => {
      const o = document.createElement("option");
      o.value = `l:${encodeURIComponent(fam)}`;
      o.textContent = fam;
      ogS.appendChild(o);
    });
    selectEl.appendChild(ogS);
  }

  if (customFonts.length) {
    const ogC = mkOg("Uploaded");
    customFonts.forEach((c) => {
      const o = document.createElement("option");
      o.value = `c:${c.id}`;
      o.textContent = c.label;
      ogC.appendChild(o);
    });
    selectEl.appendChild(ogC);
  }

  const want = preferredValue || "b:0";
  const ok = [...selectEl.options].some((o) => o.value === want);
  selectEl.value = ok ? want : "b:0";
}

function rebuildFontSelects() {
  const pc = $("fontCompany").value || "b:0";
  const pb = $("fontBooth").value || "b:0";
  populateFontSelect($("fontCompany"), pc);
  populateFontSelect($("fontBooth"), pb);
}

async function loadSystemFontList() {
  const el = $("fontSystemStatus");
  if (!el) return;
  if (!("queryLocalFonts" in window)) {
    el.textContent =
      "Installed-font listing needs Chrome or Edge (Local Font Access API). Use presets or upload a .ttf / .otf / .woff file below.";
    el.className = "status err";
    return;
  }
  el.textContent = "Requesting permission and reading font list…";
  el.className = "status";
  try {
    const fonts = await window.queryLocalFonts();
    const set = new Set();
    for (const fd of fonts) {
      if (fd.family) set.add(fd.family);
    }
    systemFontFamilies = [...set].sort((a, b) => a.localeCompare(b));
    el.textContent = `Loaded ${systemFontFamilies.length} font families. Open the menus above to choose one.`;
    el.className = "status ok";
    rebuildFontSelects();
    applyGlobalLayoutVars();
    refitAll();
  } catch (err) {
    systemFontFamilies = [];
    const msg =
      err?.name === "NotAllowedError" || err?.name === "SecurityError"
        ? "Permission denied or blocked (try HTTPS or localhost). You can still upload font files."
        : `Could not list fonts: ${err?.message || String(err)}`;
    el.textContent = msg;
    el.className = "status err";
  }
}

async function handleCustomFontFiles(fileList) {
  const statusEl = $("fontSystemStatus");
  const arr = [...fileList].filter(Boolean);
  if (!arr.length) return;

  let lastAddedId = null;
  for (const file of arr) {
    if (!/\.(ttf|otf|woff2?)$/i.test(file.name)) {
      if (statusEl) {
        statusEl.textContent = `Skipped (use .ttf, .otf, or .woff / .woff2): ${file.name}`;
        statusEl.className = "status err";
      }
      continue;
    }
    if (file.size > MAX_FONT_SIZE) {
      if (statusEl) {
        statusEl.textContent = `Skipped (font > ${MAX_FONT_SIZE / 1024 / 1024} MB): ${file.name}`;
        statusEl.className = "status err";
      }
      continue;
    }
    customFontIdSeq += 1;
    const id = String(customFontIdSeq);
    const cssFamily = `SignCustom_${id}_${Date.now().toString(36)}`;
    const blobUrl = URL.createObjectURL(file);
    activeBlobUrls.add(blobUrl);
    try {
      const ff = new FontFace(cssFamily, `url(${blobUrl})`);
      await ff.load();
      document.fonts.add(ff);
      const label = file.name.replace(/\.[^.]+$/i, "") || file.name;
      customFonts.push({ id, label, cssFamily, blobUrl });
      lastAddedId = id;
      if (statusEl) {
        statusEl.textContent = `Added: ${file.name}`;
        statusEl.className = "status ok";
      }
    } catch (err) {
      URL.revokeObjectURL(blobUrl);
      activeBlobUrls.delete(blobUrl);
      if (statusEl) {
        statusEl.textContent = `Failed to load ${file.name}: ${err?.message || String(err)}`;
        statusEl.className = "status err";
      }
    }
  }

  rebuildFontSelects();
  if (lastAddedId) {
    $("fontCompany").value = `c:${lastAddedId}`;
  }
  try {
    await document.fonts.ready;
  } catch {
    /* ignore */
  }
  applyGlobalLayoutVars();
  refitAll();
}

function applyFonts() {
  setCSSVar("--font-company", fontSelectValueToStack($("fontCompany").value));
  setCSSVar("--font-booth", fontSelectValueToStack($("fontBooth").value));
}

function applyGlobalLayoutVars() {
  applyFonts();
  setCSSVar("--logo-max-side", `${$("logoMaxSide").value}in`);
  setCSSVar("--event-logo-max-height", `${$("eventBannerMaxHeight").value}in`);
  setCSSVar("--body-text-v-offset", `${$("bodyTextOffset").value}in`);
  const fixed = useFixedLandscapeTabloid();
  if (fixed) {
    setCSSVar("--logo-scale-fr", "1");
    setCSSVar("--page-pad", `${$("pagePad").value}in`);
    setCSSVar("--center-band-margin", "0in");
    setCSSVar("--accessory-gap", "0in");
  } else {
    const scalePct = parseFloat($("logoScale").value, 10);
    const fr = Math.min(1, Math.max(0.2, (Number.isFinite(scalePct) ? scalePct : 100) / 100));
    setCSSVar("--logo-scale-fr", String(fr));
    setCSSVar("--page-pad", `${$("pagePad").value}in`);
    setCSSVar("--center-band-margin", `${$("centerBandMargin").value}in`);
    setCSSVar("--accessory-gap", `${$("accessoryGap").value}in`);
  }
  setCSSVar("--company-font-max-pt", $("companyFontMax").value);
  setCSSVar("--company-font-min-pt", $("companyFontMin").value);
  setCSSVar("--booth-font-pt", $("boothFont").value);
  updateSliderLabels();
}

/**
 * Binary search font size so the company block fits vertically in its flex region.
 */
function fitCompanyName(el) {
  const span = el.querySelector("span");
  if (!span) return;
  let maxPt = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--company-font-max-pt")) || 52;
  let minPt = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--company-font-min-pt")) || 16;
  if (minPt > maxPt) [minPt, maxPt] = [maxPt, minPt];
  let lo = minPt;
  let hi = maxPt;
  span.style.fontSize = `${hi}pt`;
  if (span.scrollHeight <= el.clientHeight && span.scrollWidth <= el.clientWidth) {
    span.style.fontSize = `${hi}pt`;
    return;
  }
  for (let iter = 0; iter < 22; iter++) {
    const mid = (lo + hi) / 2;
    span.style.fontSize = `${mid}pt`;
    const fits = span.scrollHeight <= el.clientHeight && span.scrollWidth <= el.clientWidth;
    if (fits) lo = mid;
    else hi = mid;
  }
  span.style.fontSize = `${lo}pt`;
}

/**
 * Shrink booth label + number to fit the fixed 2×1.5 in (or stacked) box.
 */
function fitBooth(box) {
  const booth = box.querySelector(".sign-booth");
  if (!booth) return;
  const maxPt = parseFloat($("boothFont").value, 10) || 120;
  let lo = 6;
  let hi = Number.isFinite(maxPt) ? maxPt : 64;
  booth.style.fontSize = `${hi}pt`;
  if (booth.scrollHeight <= box.clientHeight && booth.scrollWidth <= box.clientWidth) {
    return;
  }
  for (let iter = 0; iter < 26; iter++) {
    const mid = (lo + hi) / 2;
    booth.style.fontSize = `${mid}pt`;
    const fits = booth.scrollHeight <= box.clientHeight && booth.scrollWidth <= box.clientWidth;
    if (fits) lo = mid;
    else hi = mid;
  }
  booth.style.fontSize = `${lo}pt`;
}

function refitAll() {
  requestAnimationFrame(() => {
    document.querySelectorAll(".sign-company").forEach((box) => fitCompanyName(box));
    if (useFixedLandscapeTabloid()) {
      document.querySelectorAll(".sign-booth-box").forEach((box) => fitBooth(box));
    }
  });
}

function renderSignPages() {
  const host = $("signPages");
  host.innerHTML = "";

  if (!exhibitors.length) {
    const wrap = document.createElement("div");
    wrap.className = "sign-page placeholder-page";
    wrap.innerHTML =
      '<div class="sign-page-inner sign-page-inner--empty"><p>Load a CSV with CompanyName and BoothNumber to generate signs.</p></div>';
    host.appendChild(wrap);
    $("signCount").textContent = "";
    return;
  }

  const logoPos = Math.min(6, Math.max(1, parseInt($("logoPos").value, 10) || 2));
  const boothPos = Math.min(6, Math.max(1, parseInt($("boothPos").value, 10) || 6));

  exhibitors.forEach((row, idx) => {
    const page = document.createElement("div");
    page.className = "sign-page";
    const inner = document.createElement("div");
    inner.className = "sign-page-inner";
    if (useFixedLandscapeTabloid()) inner.classList.add("layout-landscape-tabloid");

    const slots = [];
    for (let s = 1; s <= 6; s++) {
      const slot = document.createElement("div");
      slot.className = `corner-slot slot-${s}`;
      slot.dataset.slot = String(s);
      slots.push(slot);
      inner.appendChild(slot);
    }

    const company = document.createElement("div");
    company.className = "sign-company";
    const span = document.createElement("span");
    span.textContent = row.company;
    company.appendChild(span);
    inner.appendChild(company);

    const logoSlot = slots[logoPos - 1];
    const boothSlot = slots[boothPos - 1];
    const eventLogoSlot = slots[1]; // Slot 2 (0-indexed = 1) – header center, fixed for Event Logo

    // Event Logo (banner) – always in header center (slot 2)
    if (eventLogoMarkup) {
      const eventLogoInner = document.createElement("div");
      eventLogoInner.className = "sign-event-logo";
      eventLogoInner.innerHTML = eventLogoMarkup;
      eventLogoSlot.appendChild(eventLogoInner);
    }

    // Company Logo – user positionable (default Footer Left = slot 4)
    const logoInner = document.createElement("div");
    logoInner.className = "sign-logo-inner";
    const logoHtml = row.logoMarkup || logoMarkup || '<span style="opacity:.35;font-size:9pt;">No logo</span>';
    logoInner.innerHTML = logoHtml;
    logoSlot.appendChild(logoInner);

    const booth = document.createElement("div");
    booth.className = "sign-booth";
    booth.innerHTML = `<div class="sign-booth-label">Booth</div>${escapeHtml(row.booth)}`;
    if (useFixedLandscapeTabloid()) {
      const boothBox = document.createElement("div");
      boothBox.className = "sign-booth-box";
      boothBox.appendChild(booth);
      boothSlot.appendChild(boothBox);
    } else {
      boothSlot.appendChild(booth);
    }

    if (logoPos === boothPos) {
      logoSlot.classList.add("stack-same-cell");
    }

    page.appendChild(inner);

    const pageNumEl = document.createElement("div");
    pageNumEl.className = "page-number";
    pageNumEl.textContent = String(idx + 1);
    page.appendChild(pageNumEl);

    host.appendChild(page);
  });

  $("signCount").textContent = `(${exhibitors.length} page${exhibitors.length === 1 ? "" : "s"})`;
  requestAnimationFrame(() => {
    refitAll();
    host.querySelectorAll(".sign-logo-inner img").forEach((img) => {
      if (!img.complete) img.addEventListener("load", () => refitAll(), { once: true });
    });
  });
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Export two separate printable exhibitor lists as new browser tabs.
 * User can then "Print > Save as PDF" for each to get the requested PDFs.
 */
function exportExhibitorLists() {
  if (!exhibitors || !exhibitors.length) {
    const status = $("csvStatus");
    if (status) {
      status.className = "status err";
      status.textContent = "Load a CSV or prepared list first to export exhibitor directories.";
    }
    return;
  }

  // Alphabetical by company name
  const alpha = [...exhibitors].sort((a, b) =>
    a.company.localeCompare(b.company, undefined, { sensitivity: "base" })
  );

  // By booth ascending (numeric-aware)
  const byBooth = [...exhibitors].sort((a, b) => {
    const na = parseFloat(a.booth);
    const nb = parseFloat(b.booth);
    if (!isNaN(na) && !isNaN(nb)) return na - nb;
    return a.booth.localeCompare(b.booth, undefined, { numeric: true, sensitivity: "base" });
  });

  // Open both lists synchronously so the browser treats both pop-ups as user-initiated
  openPrintableList("Exhibitors – Alphabetical", alpha);
  openPrintableList("Exhibitors – By Booth Number", byBooth);
}

/** Open a new tab with a nicely formatted, print-ready exhibitor list. */
function openPrintableList(title, list) {
  const win = window.open("", "_blank");
  if (!win) {
    const status = $("csvStatus");
    if (status) {
      status.className = "status err";
      status.textContent = "Pop-up blocked. Please allow pop-ups for this site and try again.";
    }
    return;
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>${title}</title>
  <style>
    @media print {
      @page { size: letter portrait; margin: 0.6in; }
      body { margin: 0; }
      button { display: none !important; }
    }
    body {
      font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      margin: 0.6in;
      color: #111;
      line-height: 1.4;
    }
    h1 {
      font-size: 18pt;
      margin: 0 0 0.3rem;
      border-bottom: 2px solid #1a2332;
      padding-bottom: 0.3rem;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 11pt;
    }
    th {
      background: #f0f4f8;
      text-align: left;
      padding: 8pt 10pt;
      border-bottom: 2px solid #1a2332;
      font-weight: 600;
    }
    td {
      padding: 6pt 10pt;
      border-bottom: 1px solid #ddd;
    }
    tr:nth-child(even) td {
      background: #fafafa;
    }
    .footer {
      margin-top: 2rem;
      font-size: 9pt;
      color: #666;
      border-top: 1px solid #ccc;
      padding-top: 0.5rem;
    }
  </style>
</head>
<body>
  <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:1rem; border-bottom:2px solid #1a2332; padding-bottom:0.5rem;">
    <button onclick="window.print()" style="background:#1a2332;color:white;border:none;padding:0.6rem 1.2rem;border-radius:6px;font-weight:600;cursor:pointer;font-size:1rem;">Export as PDF</button>
    <div style="text-align:right;">
      <div style="font-size:18pt;font-weight:650;">${title}</div>
      <div style="font-size:10pt;color:#555;">Total: ${list.length} exhibitor${list.length === 1 ? "" : "s"} &nbsp;•&nbsp; Generated ${new Date().toLocaleDateString()}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr><th>Company Name</th><th>Booth Number</th></tr>
    </thead>
    <tbody>
      ${list.map(item => `
        <tr>
          <td>${escapeHtml(item.company)}</td>
          <td>${escapeHtml(item.booth)}</td>
        </tr>`).join("")}
    </tbody>
  </table>

  <div class="footer">
    Trade Show ID Signs v0.1 — Internal use only
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();

  // Focus the new window so user can immediately print
  win.focus();
}

/** Revoke all tracked blob URLs and clear in-memory state (for reset / unload). */
function cleanupAll() {
  if (logoObjectUrl) {
    URL.revokeObjectURL(logoObjectUrl);
    activeBlobUrls.delete(logoObjectUrl);
    logoObjectUrl = null;
  }
  if (eventLogoObjectUrl) {
    URL.revokeObjectURL(eventLogoObjectUrl);
    activeBlobUrls.delete(eventLogoObjectUrl);
    eventLogoObjectUrl = null;
  }
  activeBlobUrls.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  });
  activeBlobUrls.clear();

  // Remove any custom FontFace objects from document.fonts
  customFonts.forEach((c) => {
    const ff = [...document.fonts].find((f) => f.family === c.cssFamily);
    if (ff) document.fonts.delete(ff);
  });
  customFonts.length = 0;
  customFontIdSeq = 0;

  exhibitors = [];
  logoMarkup = "";
  eventLogoMarkup = "";
}

function loadCSVFile(file) {
  const status = $("csvStatus");
  status.className = "status";
  status.textContent = "";

  if (file.size > MAX_CSV_SIZE) {
    status.className = "status err";
    status.textContent = `CSV too large (max ${MAX_CSV_SIZE / 1024 / 1024} MB).`;
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = String(reader.result || "").replace(/^\uFEFF/, "");
      const rows = parseCSV(text);
      if (!rows.length) throw new Error("CSV is empty.");

      const headers = rows[0].map((c) => String(c).trim());
      const { companyCol, boothCol } = mapColumns(headers);
      if (companyCol < 0 || boothCol < 0) {
        throw new Error(
          'Could not find required columns. Use headers "CompanyName" and "BoothNumber" (or common aliases like Company, Booth).'
        );
      }

      const dataRows = rows.slice(1);
      exhibitors = [];
      for (const r of dataRows) {
        const company = String(r[companyCol] ?? "").trim();
        const booth = String(r[boothCol] ?? "").trim();
        if (!company && !booth) continue;
        exhibitors.push({ company: company || "—", booth: booth || "—" });
      }

      if (!exhibitors.length) throw new Error("No data rows found after the header.");

      status.className = "status ok";
      status.textContent = `Loaded ${exhibitors.length} exhibitor(s).`;
      renderSignPages();
    } catch (e) {
      exhibitors = [];
      status.className = "status err";
      status.textContent = e.message || String(e);
      renderSignPages();
    }
  };
  reader.readAsText(file);
}

function loadLogoFile(file) {
  if (logoObjectUrl) {
    URL.revokeObjectURL(logoObjectUrl);
    activeBlobUrls.delete(logoObjectUrl);
    logoObjectUrl = null;
  }
  if (!file) {
    logoMarkup = "";
    renderSignPages();
    return;
  }
  if (file.size > MAX_LOGO_SIZE) {
    const status = $("csvStatus");
    if (status) {
      status.className = "status err";
      status.textContent = `Logo too large (max ${MAX_LOGO_SIZE / 1024 / 1024} MB).`;
    }
    return;
  }
  logoObjectUrl = URL.createObjectURL(file);
  activeBlobUrls.add(logoObjectUrl);
  const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  if (isSvg) {
    logoMarkup = `<img src="${logoObjectUrl}" alt="Company logo" />`;
  } else {
    logoMarkup = `<img src="${logoObjectUrl}" alt="Company logo" />`;
  }
  renderSignPages();
}

function loadEventLogoFile(file) {
  if (eventLogoObjectUrl) {
    URL.revokeObjectURL(eventLogoObjectUrl);
    activeBlobUrls.delete(eventLogoObjectUrl);
    eventLogoObjectUrl = null;
  }
  if (!file) {
    eventLogoMarkup = "";
    renderSignPages();
    return;
  }
  if (file.size > MAX_LOGO_SIZE) {
    const status = $("csvStatus");
    if (status) {
      status.className = "status err";
      status.textContent = `Event logo too large (max ${MAX_LOGO_SIZE / 1024 / 1024} MB).`;
    }
    return;
  }
  eventLogoObjectUrl = URL.createObjectURL(file);
  activeBlobUrls.add(eventLogoObjectUrl);
  const isSvg = file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
  if (isSvg) {
    eventLogoMarkup = `<img src="${eventLogoObjectUrl}" alt="Event logo" />`;
  } else {
    eventLogoMarkup = `<img src="${eventLogoObjectUrl}" alt="Event logo" />`;
  }
  renderSignPages();
}

function loadPreparedFile(file) {
  const status = $("csvStatus");
  if (status) {
    status.className = "status";
    status.textContent = "Loading prepared list…";
  }

  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result || "{}");
      if (!data.exhibitors || !Array.isArray(data.exhibitors)) {
        throw new Error("Invalid prepared list file (missing exhibitors array).");
      }

      exhibitors = [];
      for (const row of data.exhibitors) {
        const company = String(row.company || "").trim();
        const booth = String(row.booth || "").trim();
        if (!company && !booth) continue;

        let logoMarkup = "";
        if (row.logoDataUrl) {
          // Use the embedded data URL directly
          logoMarkup = `<img src="${row.logoDataUrl}" alt="Company logo" />`;
        }

        exhibitors.push({
          company: company || "—",
          booth: booth || "—",
          logoMarkup
        });
      }

      if (!exhibitors.length) throw new Error("No valid exhibitors found in prepared list.");

      if (status) {
        status.className = "status ok";
        status.textContent = `Loaded ${exhibitors.length} exhibitor(s) with logos.`;
      }

      // Show the editor if still on start screen
      const appShell = document.getElementById("app-shell");
      const startScreen = document.getElementById("start-screen");
      if (startScreen && startScreen.hidden === false) {
        showEditor();
      }

      renderSignPages();
    } catch (e) {
      if (status) {
        status.className = "status err";
        status.textContent = e.message || "Failed to load prepared list.";
      }
    }
  };
  reader.readAsText(file);
}

function fillPlacementSelects() {
  const logoSel = $("logoPos");
  const boothSel = $("boothPos");
  logoSel.innerHTML = "";
  boothSel.innerHTML = "";
  POSITION_OPTIONS.forEach((opt) => {
    const o1 = document.createElement("option");
    o1.value = opt.value;
    o1.textContent = opt.label;
    logoSel.appendChild(o1);
    const o2 = document.createElement("option");
    o2.value = opt.value;
    o2.textContent = opt.label;
    boothSel.appendChild(o2);
  });
  logoSel.value = "4";
  boothSel.value = "6";
}

function wireEvents() {
  $("csvInput").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) loadCSVFile(f);
  });

  $("btnListSystemFonts").addEventListener("click", () => {
    loadSystemFontList();
  });

  $("fontCustomInput").addEventListener("change", (e) => {
    const inp = e.target;
    const files = inp.files;
    if (files && files.length) handleCustomFontFiles(files);
    inp.value = "";
  });

  $("logoInput").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    loadLogoFile(f || null);
  });

  $("eventLogoInput").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    loadEventLogoFile(f || null);
  });

  $("preparedInput").addEventListener("change", (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) loadPreparedFile(f);
    // clear input so same file can be re-selected if needed
    e.target.value = "";
  });

  $("paperSize").addEventListener("change", () => {
    syncLayoutFromPaperOrientation();
  });

  document.querySelectorAll('input[name="orientation"]').forEach((r) => {
    r.addEventListener("change", () => {
      syncLayoutFromPaperOrientation();
    });
  });

  $("logoPos").addEventListener("change", () => {
    if (exhibitors.length) renderSignPages();
  });
  $("boothPos").addEventListener("change", () => {
    if (exhibitors.length) renderSignPages();
  });

  ["fontCompany", "fontBooth"].forEach((id) => {
    $(id).addEventListener("change", () => {
      applyGlobalLayoutVars();
      refitAll();
    });
  });

  const sliderIds = [
    "logoScale",
    "logoMaxSide",
    "eventBannerMaxHeight",
    "bodyTextOffset",
    "companyFontMax",
    "companyFontMin",
    "boothFont",
    "pagePad",
    "centerBandMargin",
    "accessoryGap",
  ];
  sliderIds.forEach((id) => {
    $(id).addEventListener("input", () => {
      applyGlobalLayoutVars();
      refitAll();
    });
  });

  $("btnPrint").addEventListener("click", () => window.print());
  $("btnExportLists").addEventListener("click", exportExhibitorLists);
  $("btnReset").addEventListener("click", () => {
    if (confirm("Clear all data, logos, and custom fonts?")) {
      cleanupAll();
      renderSignPages();
      // Clear status messages
      const csvStatus = $("csvStatus");
      if (csvStatus) csvStatus.textContent = "";
      const fontStatus = $("fontSystemStatus");
      if (fontStatus) fontStatus.textContent = "";
    }
  });

  window.addEventListener("beforeunload", cleanupAll);

  window.addEventListener("resize", () => {
    refitAll();
  });
}

function showEditor(fromPrepared = false) {
  const start = document.getElementById("start-screen");
  const app = document.getElementById("app-shell");
  if (start) start.hidden = true;
  if (app) {
    app.hidden = false;
    app.style.display = ""; // ensure it's visible even if CSS had display:none somewhere
  }

  // Ensure layout is correct after showing
  requestAnimationFrame(() => {
    updatePaperCSS();
    applyGlobalLayoutVars();
    refitAll();
  });

  if (fromPrepared) {
    // Highlight the prepared list upload field to guide the user
    const preparedInput = $("preparedInput");
    const preparedLabel = preparedInput ? preparedInput.closest("label") : null;
    if (preparedLabel) {
      preparedLabel.style.transition = "box-shadow 0.2s ease";
      preparedLabel.style.boxShadow = "0 0 0 3px #3b82f6";
      setTimeout(() => {
        if (preparedLabel) preparedLabel.style.boxShadow = "";
      }, 1800);
    }

    // Show a helpful status message
    const status = $("csvStatus");
    if (status) {
      status.className = "status";
      status.textContent = "Upload your Prepared Companies List (.json) below to load all company logos at once.";
      setTimeout(() => {
        if (status && status.textContent.includes("Prepared")) {
          status.textContent = "";
        }
      }, 4500);
    }
  }
}

function init() {
  fillPlacementSelects();
  rebuildFontSelects();
  syncLandscapePaperOptions();
  updatePaperCSS();
  applyGlobalLayoutVars();
  toggleLayoutModeUI();
  wireEvents();

  // Choice buttons only exist on the start page (index.html)
  const btnPrepared = document.getElementById("btnPrepared");
  const btnManual = document.getElementById("btnManual");
  if (btnPrepared) btnPrepared.addEventListener("click", () => showEditor(true));
  if (btnManual) btnManual.addEventListener("click", () => showEditor(false));

  // Do not auto-render until user enters editor
  // renderSignPages() will be called after CSV or when needed
}

init();
