# FactoryProof design system

Factory officers compare the same record across buyers, inspect source text, then prepare a report. The register uses strong horizontal alignment, date windows and source references to show those relationships. Every example identifies synthetic records and fictional buyers. Report copy describes preparation and reviewer decisions without implying certification.

## Visual language

- Use the F and check mark with a Manrope wordmark. On paper the mark uses teal. On the navy workspace header it uses mint.
- A static lilac, warm gold and mint gradient fades into the upper-right corner of the homepage. The navy workspace header uses a darker version. Keep charts, tables, source documents and status colors independent of this decoration. At 620px and below, place the homepage language switch beside the logo and the links on the next row.
- Shared tokens live in apps/web/app/globals.css. Paper #f6f7f3, ink #172e38, teal #206657, muted text #50656c, border #d7dfda, pale teal #e6f1eb, amber #84530d on #fff2d5. Missing records use dark rust on peach. Each result has an icon and text.
- Local Manrope headings and DM Sans body, tabular numbers, unbroken ISO dates in reasons and wrapping filenames. Body 16px, working text 15px, compact metadata 13px. Labels stay visible outside inputs. Control radius 6px, panels 8px and dialogs 10px.
- Landing shows an illustrative drill on one time axis from 26 December 2025 through 26 December 2026. The drill falls 121 days into that year. A’s cutoff falls 182 days in. The original synthetic PDF opens from its title. The illustration is independent of workspace state.

## Layout and behavior

Content and navigation share a 1460px maximum width in the workspace and 1280px on public pages. Mobile gutters are 16px. A secondary route bar folds into an Escape-aware menu at 980px. Reset stays separate from the comparison action.

My company shows document processing counts before the first comparison. Afterward, Readiness shows the weighted score and a chart of unweighted findings. Documents keeps the original files and their processing states accessible. Buyer requirements shows one checklist at a time with expandable rule details.

Documents shows one format icon and one line per filename. Long names truncate before the extension. The button keeps the full name for assistive technology and inspection. Label synthetic records once with the demo list count.

Comparison shows a document animation while the request is pending. Reduced motion keeps the documents still. If inputs change, show the date and buyers of the previous results until a new comparison completes. Totals remain stable while filtering evidence groups. Keep filenames and quoted passages in source inspection. What to collect shows the reporting period once per request and gives certificate validity dates full ink contrast at 16px and weight 700. Wide comparisons scroll within a named, keyboard-focusable region. At 800px and below buyers stack under their evidence type with explicit names.

The demo Contradictions screen places the optional attendance CSV beside the controls on desktop and below them on mobile. Downloading it leaves the workspace unchanged. Adding it uses the normal document processing queue.

Use native dialogs and controls. A reviewer can open a result with Enter, follow a citation to the exact highlighted text or switch to the original, then press Escape to return to the launching cell. The rule editor keeps its preview and confirmation outside the scrolling field list. Keep 44px touch heights, visible focus, status announcements and keyboard operation. Reduced motion disables the short hero entrance and control transitions.

## Browser checks

Run the local Worker preview and Playwright as described in README.md. The local layout test provisions a synthetic private tenant, uploads a two-page PDF, checks six long buyer names, runs comparison, opens page two and saves a review. It checks widths from 320 to 1440px. Inspect the landing, My company, comparison, rule editor and source panel at 1440×900 and 390×844 after visual changes.

## Collection view

The results and collection buttons share a labeled group. Keep the run label, stale warning and unfiltered summary above them. The register aligns scope and time, requested action and reason, then direct buyer links. Each link shows the rule version and saved check number. On narrow screens these three areas stack. Closing inspection restores the launch control. The collection count denotes requests and the detail count denotes affected checks.

## Architecture chart

The architecture page holds only the chart: one flat flowchart at a time, chosen from a left sidebar. Small teal packets carry synthetic sample data along the arrows, amber ones show a backup path, and the box at work turns teal. Clicking a box stops the film and explains that box; Pause and Play control it. With reduced motion nothing moves until Play is pressed, and then only the highlight steps forward. No gradients or 3D. At 1160px the sidebar moves above the chart; at 960px the chart runs downwards.
