# SSC Study 0.8.0

[Open SSC Study](https://ssc-study-337.vercel.app/) · personal, single-owner deployment.

1. Export history from your old extension dashboard. Preserve the backup privately.
2. In the [owner SQL editor](https://supabase.com/dashboard/project/ogkasburpwobohoowpso/sql/new) run `select study.code();` and paste the returned code into the website on your laptop. Each code grants full data access and expires after ten minutes or one use. Never share it.
3. From Devices generate a code for the tablet website. The tablet only needs a browser. Use trusted profiles only. Closing a tab does not erase cached records or sign you out.
4. Extract the repository ZIP. Replace the files inside the original unpacked extension folder, keeping manifest.json at its root. Reload the existing entry in chrome://extensions and refresh Testbook. For a new install choose Load unpacked on the folder containing manifest.json.
5. Refresh the website in the same laptop Chrome profile. Open Devices → Connect extension & upload mocks and confirm. For manual pairing use a fresh code in the popup. Completed scans are uploaded, including prior complete attempts. Import the old Export history JSON under Devices for legacy revision notes and partial attempts. Use the web app for new synced reviews. The original extension dashboard remains local and its edits do not sync back automatically.
6. Check the sync status on each device before switching. Use Devices to resolve conflicts or back up. Review offline after one online load and sync. Cached data can be evicted. A paused free database must be resumed in Supabase. If a device is lost, revoke all access in the private owner SQL editor with `delete from study.devices;` and pair trusted devices again in cleared profiles. Revocation cannot erase offline copies.

## Scope

Only scan authorized completed reviews with four sections of 25. Single-owner database, no public signup. Existing cloud attempts are preserved on upload conflicts. The dashboard scores verified CHSL attempts. CGL and Selection Post are separate practice filters. Topic suggestions and the starter coverage list are approximate. Strong across mocks requires 9 correct without guess tags out of 10 distinct recent questions across at least three attempts. This is a signal, not a guarantee. No paid AI calls. Copy for tutor sends nothing until you paste the text yourself.

## Development

Static site deployed by vercel.json, shared analytics libraries and an IndexedDB cache. db/setup.sql is for a new empty Supabase project only. rpc.js contains a publishable key only. Forks must configure their own backend and URLs. Never ship a service role key. Run `node --test tests/{scanner,analytics,study,upload,bridge}.test.js` from the repo root in Bash. Other tests require a private export. Recheck the scan against Testbook after UI changes.

## Historical notes for 0.3.0

Local Chrome Manifest V3 utility for reviewing your own completed SSC CHSL Tier-I mocks. Not affiliated with Testbook. Only use on authorized completed-test review pages, not live exams. No API key or external data transmission is required.

## Install / upgrade
1. Unzip the downloaded archive into a permanent folder.
2. Open chrome://extensions, enable Developer mode, and select Load unpacked.
3. Select the folder containing manifest.json. Disable the older version to avoid duplicate content scripts. Reload the Testbook tab.
4. Open a completed SSC CHSL mock's Solutions/Review page. Select all questions (clear any filters), preferably English or the first displayed section.
5. Click the extension and Analyze full test. Keep that tab open. The popup may close and reopen; progress lives in the page's content script. Do not refresh or navigate away before exporting.
6. Export JSON or copy the analysis prompt. A partial scan is also exportable; check completeness and warnings.

## Changes
- Four recognized CHSL sections, 25 questions each, in the displayed tab order; supports local numbering 1–25 and global numbering 1–100 in that order.
- Rewinds each section to its first question; verifies exact section and displayed number before capture and next navigation. Does not advance past Q25 using Next.
- Stops on wrong, skipped or duplicate navigation rather than silently renumbering a missing record. Retains collected data after cancellation or errors while the page stays loaded.
- Uses the uploaded Testbook option selector and CSS class tokens, signed marks, question text before the option elements, and explicit unknown-answer/status values. Visual content is flagged, not reconstructed or downloaded.
- Report includes displayed, section-local, and global numbers, coverage, per-section counts, unknown counts and warnings. `complete` means 100 records, not necessarily 100 verified answers.
- Popup supports stop, progress polling, and partial export. Data is in memory only, lost on refresh/tab close, or replaced by starting a new full scan.

## Limitations
The actual live Testbook DOM was not supplied; the DOM selectors are based on the original code, and the test page below is synthetic. Live compatibility is not guaranteed. Section labels outside supported aliases, filtered reviews, multiple visible cards, differing layouts, reordered global numbers, or a test with a different section size may stop the scan. Visual content may require manual inspection. Status/answer values that cannot be confidently verified are null, and text extraction remains heuristic. Scan is designed for four 25-question sections, not every Testbook exam. The extension does not itself run an AI model.

## Tests
Run `node --test tests/scanner.test.js` (Node 18+). Open tests/fixture.html in a normal browser to check the extractor against synthetic DOM markup. No npm packages required. The fixture does not exercise a real Testbook session.

## Version 0.4 — SSC Prep Intelligence

Install by extracting the installation ZIP and selecting the folder that directly contains `manifest.json` in Chrome's Load unpacked dialog. Disable the old copy, or replace its files in place and Reload it. Reload the Testbook review page afterward. The new `storage` permission keeps mock history and revision notes in Chrome locally. The existing four-section scanner remains intact.

Select the actual exam category in the popup before scanning. A completed scan is saved automatically; partial scans can be exported and manually imported. Open preparation dashboard for score trends, section accuracy, keyword-based topic suggestions, due revision, mock history and backup export. Imports support the original single mock JSON and this version's own backup. Select the correct category for each legacy import. Selection Post and Other do not enter CHSL analytics. The scanner itself still expects four sections of 25 questions.

Scores require 100 unique numbered questions, 25 per CHSL subject, no explicit incomplete flag, and consistent known statuses. Older or ambiguous records may not produce a verified score. The local topic classifier is heuristic, not AI. Cause labels are entered by the learner; the coaching prompt can be pasted into ChatGPT for more nuanced analysis. Images and full official solution explanations are not captured. No API key, external server or network AI calls are needed. Chrome local storage has a quota: export backups regularly, especially before removing the extension. Removing the extension can delete its local data. Import original mock exports to migrate from older versions.

Run local tests: `node tests/scanner.test.js` and `node tests/analytics.test.js`. Chrome/Testbook end-to-end behavior must still be confirmed in a real session.

## v0.4.1 — outcome recovery and dashboard repair

Back up history using Export history before updating. Extract this ZIP directly into the existing v0.4.0 unpacked extension folder (overwrite files), then reload that same extension in chrome://extensions and refresh Testbook. If installing in a different folder, import the backup instead. Do not remove the old extension before backing up.

The analytics engine recovers outcomes from the captured Testbook review label, awarded marks under CHSL scoring, and available selected/official option evidence. Conflicts remain unknown. Existing raw reports are not rewritten. Missing selected options are not guessed. The dashboard uses clean question text for keyword suggestions and shows unknown counts and historical marks opportunity separately. Actual attempt date, name and category can be corrected in Mock history. If a file is tagged Selection Post, it stays excluded from CHSL unless you explicitly correct the category. Review dates and names are not inferred.

Regression checks use a real user export locally (not distributed in this ZIP): 63 correct, 16 incorrect, 21 skipped, 118/200 when explicitly categorized as CHSL. Live DOM testing still required; selected-answer capture may remain unavailable. Topic tags are suggestions, not AI classifications.

## v0.5.0 — Question intelligence
- Standard scan checks completed attempt identity (Testbook test ID and attempt number) before navigating. A repeated scan is rejected, irrespective of category or score. Different attempt numbers remain separate. If no Testbook identity is available, exact full question/outcome/time records are compared only within the same category.
- Enrich existing scan explicitly rescans for missing solution text and metadata. It updates the same record only when question order/text and known outcomes agree. It never adds a duplicate record for the same Testbook attempt. Existing conflicting data is retained. Older duplicate records are excluded from dashboard metrics, not deleted; backups retain raw records.
- Question intelligence includes search, exam/subject/mock/outcome/cause/state filtering, time and peer-accuracy sorting, suggested topics and subtopics, manual overrides, official answers, practice, notes, and per-question revision activity.
- Mark understood removes a question from the active revision queue; the Mastered archive retains it and Return to review reverses it. This is user-assessed understanding, not proof of mastery. Practice does not change original mock marks. Incorrect practice reopens review.
- Review cause table separates conceptual gaps, calculation errors, carelessness, time pressure, guesses, and forgotten facts/formulas. Legacy Concept gap tags are recognized.
- Solution text is extracted only when a visible Solution heading can be found after the options. Old exports may contain official answers but not explanations. Visual content remains flagged, not reproduced. Original incorrect selected options cannot be reconstructed if Testbook does not expose them. Correct selections inferred from known outcomes are explicitly labeled.
- Paper date and actual attempt date are separate. Mock names are discovered heuristically. AI tutoring remains copy-to-clipboard; local taxonomy is rule-based, not AI inference.
- No new permissions. Chrome local storage quota still applies; check the usage indicator and make regular backups. A future IndexedDB migration is recommended for a multi-year library.
- Upgrade by backing up, replacing files in the existing unpacked folder, reloading the extension, and refreshing Testbook. Use Enrich existing scan for previous mocks if explanations are missing.
- Tests: `node tests/analytics.test.js`, `node tests/scanner.test.js`, `node tests/learning.test.js /path/to/export.json`, `node tests/background.test.js /path/to/export.json`. The latter two regression tests use the supplied 118/200 mock; the export is not included in the package. Live Testbook compatibility is not verified. Browser fixture could not complete in the local headless environment.

## v0.6.0 — Live study priorities and Analytics Lab

- Study Next now separates historical wrong/skipped counts from currently open learning items, understood misses, due/scheduled questions, and unresolved marks gap. Mark understood removes that question's marks gap from the active queue without altering the historical score. Reopening restores it. Due items rank before scheduled items; flagged correct questions are counted but do not invent lost marks.
- Analytics Lab adds selectable history windows, a user-editable score target, best/average/latest verified score, coverage, subject pace and accuracy, historical versus unresolved marks gap, topic/subtopic drill-down, repeated misses, high-peer-success misses, slow attempts, and practice outcomes. Historical marks gaps are not forecasts. Peer success is a proxy, not an official difficulty label. Understood is self-reported, not proven mastery.
- Preserves the existing extension storage and scanning engine. Reload the same unpacked extension directory after replacing files. Export history before upgrading. No new permissions or API keys. Existing local storage quota remains; long-term database migration is not part of this update.
- Regression tests: `node tests/insights.test.js path/to/mock.json` and `node tests/dashboard.test.js path/to/mock.json` use the user's locally exported fixture. No private test export is bundled. Dashboard integration uses a mock DOM and local storage, not a real Chrome session.

## Version 0.8.0
Replace the unpacked extension files in the original directory and reload. Allow the unlimitedStorage permission to remove the default extension quota. Available disk space still limits storage. Choose the exam on every scan. For paired users use Progress → Mock history → Save exam on the site, then Manual pairing & retry → Sync uploads & exam labels in Chrome. Labels reconcile for matching saved attempts and preserve conflicting edits. Apply db/labels.sql after db/setup.sql for new self-hosted deployments.

If cloud sync fails, pending edits remain on that browser. Export a backup before clearing storage. For a paused project, resume it in Supabase before retrying sync. No background keep-alive service is installed.
