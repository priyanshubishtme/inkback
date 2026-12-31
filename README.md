# Inkback

**A small place to come back to your own hand.** Inkback is a free, browser-based handwriting practice site. It offers guided practice and printable pages; the real writing happens on paper.

**Where to start**

Write a short practice line and review the scorecard. Use the backup option before clearing browser storage or moving to another device. Keep handwriting samples private.

- No account or backend
- Plain HTML, CSS, and JavaScript
- Progress and saved records stay in the browser unless you export a backup
- No install or build step

## Run Inkback locally

1. Open a terminal in the repository folder.
2. Start a local static server:

   ```sh
   python -m http.server 8000
   ```

   On Windows, `py -m http.server 8000` is another option.
3. Open <http://localhost:8000> in a modern browser.
4. Press `Ctrl+C` in the terminal to stop the server.

Run the server from the repository root so feature folders and shared files resolve correctly. Inkback does not need `npm install`, a build command, environment variables, an API key, or a login. The optional Scan OCR library and language data are loaded from third-party CDNs and need an internet connection.

## What you can do

| Page | What it is for |
| --- | --- |
| **Home** | Get a handwriting scorecard, begin a 30-day Journey, browse printable workbooks or make a personal workbook. |
| **Write** | Arrange text on handwriting-style paper, adjust the page, add a doodle or photo, and print or download the result. |
| **Journey** | Choose 30 days of neat handwriting or faster handwriting. Each course has six chapters, timed practice and links to video demonstrations. Keep dated progress, notes, self-checks, and optional practice photos. |
| **Workbooks** | Browse printable practice for letters, cursive, numbers, words, and sentences, or make a multi-page workbook from your own text. |
| **Scan** | Clean up a photographed page, optionally run English OCR, edit the extracted text, or keep the cleaned page as an image. |
| **Backup** | Transfer selected records or photos between browsers. |

The shared navigation links to all six pages. The layout adapts to mobile screens, and the Home animation respects reduced motion. The former Templates editor has been removed; its old URLs redirect to Workbooks.

## Handwriting scorecard

Choose a close photograph of one to eight English lines on light paper. The first analysis loads an English text reader and WebAssembly runtime (~19 MB) from this site. Compare the transcription with what you wrote, select a suggested drill, then use **Check my rewrite** to compare two attempts in the same tab. The printable practice sheet uses the drill text and your Journey style.

The automatic reading estimate combines mean character confidence and agreement between greyscale and thresholded readings. Providing a comparable reference switches to normalised letter edit similarity. The comparison ignores spaces, punctuation, case and digits. It needs at least six letters and 40% similarity to use the reference. Differences can come from the model, lighting, handwriting or the entered text. The estimate is not a validated human readability score.

Shape checks use approximate character locations and visible ink boundaries. The reader adjusts for slant and looks for thin joins to check enclosed space, dots, relative height and descenders in cursive and semi-cursive writing. It skips shapes with unclear boundaries. The score weights reading, shape checks and alignment 5:4:1, omitting shapes and rescaling the other weights when fewer than three checks are possible. A still photo cannot show pen pressure, speed or stroke order.

The photo viewer outlines flagged areas and magnifies the selected letter. Solid outlines indicate possible shape issues and dashed outlines indicate uncertain readings. Use the arrows to move between marks and see a correction exercise. Locations are approximate, especially in connected writing. Enter the original words to check for mismatches. In Journey Photos, choose **Practise** on a mark to prioritise its exercise.

The scorecard photo stays in memory. **Use in Journey** sends only the measurements and drill recommendations to the next unfinished day. Shuffle the reaction without changing the score. Save the card as a PNG or use the share button on devices that support file sharing.

## From Scan to practice

In Scan, use the camera or upload a photo. Choose **Analyse handwriting** for a cropped sample of 1–8 English lines. Inspect a highlighted letter and choose **Use in Journey** to send its drill and measurements to the next lesson. Choose **Read printed text** for printed pages. Either result can be edited and sent to Workbooks or Write.

## Personalised Journey

Add a sample in setup to save a Day 1 photo, or choose a day in **Photos**. Existing photos have an **Analyse saved photo** option. The latest analysis up to each lesson supplies its warm-up, a technique to practise and a self-check. Recurring skills from the three previous samples get priority. Practice moves between a model, sentence work and writing from memory. Days 1 and 30 keep the comparison passage first.

**Make my workbook** includes the drill and the lesson text with your chosen style and spacing. Independent rounds leave the repeated lines blank after the first model. **Print lesson** includes the drill on the one-page practice sheet.

**Progress** compares your earliest and latest analysed days. Select any day for the individual readings and counts of comparable letter checks. Photos of just the course sentence on Days 1, 10, 20 and 30 make comparisons easier. A separate sentence match appears at 70% similarity or above. The main reading measure always uses the automatic estimate. A missing sample never counts as zero.

Journey backups include the measurements and drills. Photos have a separate backup option. Transcripts are held in memory. Choosing a new path clears analyses and practice records but retains photos for optional reanalysis.

## Practise a line

Pick a goal in Journey. Copy the model on paper, read the day’s cue and rewrite it. **Make a tracing sheet** opens the same example in Workbooks. Choose cursive, semi-cursive or BCR print independently of speed or neatness. An optional photo of multiple lines suggests workbook spacing based on the visible ink bands. Mark a lesson complete to unlock a shortcut to the next unfinished day. You can revisit any day from Lessons.

The neatness course works on size, shape, spacing and line placement. See [Oxford Health’s handwriting guide](https://oxfordhealth.nhs.uk/wp-content/uploads/sites/22/2021/08/Handwriting-the-7-Ss.pdf). The speed course uses short transcription rounds and self-review, drawing on [research on handwriting fluency in school-age learners](https://pmc.ncbi.nlm.nih.gov/articles/PMC9204270/). Record the number of complete, readable words you wrote in one minute. Days 1 and 30 use the same text for comparison. Counts are self-reported and travel in the Journey backup. Video links open YouTube only when selected.

Each design or collection opens in [the A4 editor](workbooks/editor.html). Select **Preview** to jump to the sheets, then **Print / PDF**. Use A4 portrait and 100% scale. The preview and print layout share the same page breaks. Dotted letters and lines print with background graphics disabled.

The workbook editor previews incoming text from Journey, Home and Scan without replacing your saved sheet. Editing the preview saves it in place of the previous workbook. Reload before editing to return to the saved sheet.

### Customize a tracing sheet

- **Rows per prompt** sets the number of writing rows for each line of text.
- **Guided rows** repeats the example across every row by default. Select **First row only** to practise independently below it.
- **Tracing style** offers light, dark and dotted examples. Pick **No guide** for handwriting lines without tracing text.

Short prompts repeat as many times as fit between the margins. Long prompts wrap before printing. Both Journey and Workbooks use the same font measurements in `tracing.js`.

## How the project fits together

Inkback is a static site. A host serves the files; the browser runs the tools and stores the user's local data. There is no Inkback application server or account service.

```mermaid
flowchart TD
    source["Repository: HTML, CSS, JavaScript"] --> host["GitHub Pages or another static host"]
    host --> browser["Visitor's browser"]
    browser --> features["Home, Write, Journey, Workbooks, Scan"]
    features --> storage["localStorage: progress, settings, saved records"]
    features --> photos["IndexedDB: compressed Journey photos"]
    storage --> backup["Optional user-managed JSON backup"]
    photos --> backup
    backup -->|Import| storage
    backup -->|Restore photos| photos
```

## Repository map

```text
.
├── index.html                 # Home page
├── fonts/                     # Local Fontsource subsets and licenses
├── styles.css                 # Shared design system and navigation
├── script.js                  # Shared navigation behavior
├── landing.css                # Home page styles
├── home.js                    # Home preview and photo comparison
├── ink.js, ink.css            # Home pen and scroll-driven ink trail
├── backup.js                  # Shared local-data backup and photo storage
├── write/                     # Handwriting composition tool
├── journey/                   # 30-session practice journey
├── workbooks/                 # Workbook library and personal workbook maker
├── scan/                      # Image cleanup and OCR
├── templates/index.html       # Retired URL redirect to Workbooks
├── DEPLOYMENT.md              # GitHub Pages setup and publishing help
└── studio.html, letter.html,  # Older root URLs kept as redirects
   practice.html, templates.html,
   ocr.html, tools.html
```

The four active tool folders (`write/`, `journey/`, `workbooks/`, and `scan/`) each contain their own page, JavaScript, and CSS. The `templates/` folder now contains only a compatibility redirect; the editor, gallery, and export code have been removed.

## Progress, backups, and privacy

Inkback stores supported progress, settings, and saved records in the current browser's `localStorage`. Compressed Journey practice photos are stored in IndexedDB. Browser storage is specific to a site address and browser profile: data on `localhost` does not automatically appear on GitHub Pages or another device.

Open **Backup** in the main navigation and choose the categories to transfer.

- **Download backup**: download a JSON file containing supported Inkback localStorage records and saved Journey photos.
- **Import selected data**: choose a file or paste its JSON and confirm the restore. Matching Inkback records and photo IDs are replaced.

Export a backup before clearing browser data or moving to another site/device. Backup files are **not encrypted** and may contain private notes and photos; keep them somewhere private. Clearing browser data without a backup can permanently remove local progress.

If you used the retired Templates editor, its old local draft record (`inkback-template-drafts-v1`) is left untouched by this update. It may be included in a general backup, but there is no longer an editor in Inkback that can open it. The site does not delete old browser data automatically.

Inkback has no own server to receive your writing or practice photos. Your browser does make ordinary requests to the static host and to external resource providers for the optional OCR library and language files. OCR runs in the browser; printed text is usually easier to recognize than handwriting, so check and correct the result.

## Check your changes

There is no compile step. If Node.js is installed, check the syntax of changed JavaScript files with `node --check`, for example:

```sh
node --check script.js
node --check write/write.js
node --check scan/scan.js
```

For a manual smoke test, run the local server and visit Home, Write, Journey, Workbooks, and Scan. Check desktop and mobile widths; test Write controls and print preview; save and reload a Journey entry; print a workbook; upload a page in Scan; and export/import a backup. Open the old Templates URL to confirm it redirects to Workbooks. Print layouts can vary by browser, so inspect the browser's print preview before printing a full set. The browser checks below also compare PDF page counts with the screen preview.

### Browser tests

With Playwright installed locally, run these commands from the repository root.

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tests/navigation.cjs
node tests/practice.cjs
node tests/journey.cjs
node tests/adaptive.cjs
node tests/highlights.cjs
node tests/scan-plan.cjs
node tests/media.cjs
node tests/backup.cjs
node tests/tools.cjs
node tests/ink.cjs
```

Set `ALL_PRINTS=1` to check every workbook PDF and `TEST_OCR=1` to include the network-dependent OCR test. Use `BROWSER_CHANNEL=msedge` to run against installed Edge. Tests start an ephemeral loopback server under the same URL prefix as GitHub Pages and use isolated browser storage.

## Deploy

GitHub Pages is the recommended host because this repository is already on GitHub and does not need a build. Follow [`DEPLOYMENT.md`](DEPLOYMENT.md) for setup, the expected project URL, publishing updates, troubleshooting, and guidance for moving local progress to the published site. GitHub Pages must be enabled in the repository settings before the site is live.
The bundled typefaces come from Fontsource. See [OFL](fonts/OFL.txt) and [Apache 2.0](fonts/Apache-2.0.txt) for license terms.

### Check the Home ink trail

Scroll from the notebook to the footer. The blue stroke should follow the
nib through the loops, finish just above the wordmark and retract on the
return trip. With reduced motion enabled, the pen stays on the notebook.

The ink test checks the painted pixels as well as the SVG geometry.
Run it after changes to Home section heights, margins or the pen artwork.

## License

The [MIT license](LICENSE) covers original source code by Priyanshu Bisht. It excludes artwork, fonts, media, datasets, model files and third-party code. Those materials retain their respective terms. See [recognition notices](recognition/ThirdPartyNotices.txt) and the [font licenses](fonts/).
