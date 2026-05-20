# Trade Show ID Signs

**v0.1 – Initial MVP**

Print-ready exhibitor sign generator for trade shows.  
Drop in a CSV of companies + booth numbers, add your event logo, adjust layout, then print or save as PDF.

> This is the stable v0.1 release. Work on v1.1 (improved UX, additional layout controls, and enhanced team-friendly features) is planned next.

## Quick Start (for team members)

1. Download or copy the entire `trade-show-id-signs` folder.
2. Open `index.html` in **Chrome or Edge** (best font & print support).
   - This is the **start screen** where you choose your workflow.
3. (Recommended) Serve it locally for best results:
   ```bash
   # macOS / Linux
   python3 -m http.server 8080
   # then open http://localhost:8080 in your browser
   ```
   Or on Windows:
   ```powershell
   python -m http.server 8080
   ```

## Page Structure

- `index.html` – Start / choice screen (Yes = prepared list, No = manual logo assignment)
- `editor.html` – Full sign editor with live preview, layout controls, and print/PDF export
- `list-formatter.html` – Step-by-step CSV upload + per-company logo assignment tool

## How to Use

1. **Upload exhibitor list** (.csv)  
   Must contain columns named `CompanyName` and `BoothNumber` (or common aliases: Company, Booth, etc.).  
   Quoted fields and UTF-8 BOM are supported.

2. **Upload event logo** (.png or .svg)

3. Choose paper size, orientation, fonts, logo/booth placement, bleed margin, and fine-tune layout.

4. Click **Print / Save as PDF** (or Ctrl/Cmd+P).  
   Use your browser’s print dialog to select the correct paper size and “Save as PDF”.

## Security & Privacy Notes

- Everything runs **entirely in your browser**. No data is sent to any server.
- Uploaded files (CSV, logos, fonts) stay on your machine.
- Custom fonts and logos create temporary blob URLs that are automatically cleaned up when you reset or close the page.
- File size limits protect against accidental huge uploads:
  - CSV: max 5 MB
  - Logo: max 10 MB
  - Font files: max 5 MB each

## Resetting Between Events

Click the **Reset all** button (bottom of the Layout section) to clear the current CSV, logo, custom fonts, and all settings.

## Browser Requirements

- **Recommended**: Google Chrome or Microsoft Edge (latest)
- Firefox and Safari work for basic printing but lack the “List fonts on this computer” feature.
- Works offline once the page is loaded.

## Known Limitations

- Landscape is locked to 11×17 in (Tabloid) for the official sign spec.
- Very large CSVs (> a few thousand rows) may slow down the preview.
- SVG logos with embedded scripts are loaded as-is (we do not execute them, but exercise caution with untrusted files).

## Sample CSV Format

```
CompanyName,BoothNumber
Acme Corp,100
Beta Industries,205-A
...
```

## Support

Contact your event production team if you need help with CSV formatting or layout presets.

---

Made for internal company use. Safe for team distribution.