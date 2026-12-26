# SSC Study 1.0

Personal Testbook review extension and [paired study site](https://ssc-study-337.vercel.app). Use only on your own completed mock reviews. There is no live exam support. This project is independent of Testbook.

## Upgrade once from 0.7.1 or 0.8.0

1. Keep two backups. Use **Devices → Export backup** on the site, then **Local tools → Local history & backup → Export history** in the old extension. Keep both files private.
2. Save a copy of the old extension directory. Extract the new extension files into the original directory, with manifest.json at its root. Open chrome://extensions and reload the existing entry. Accept the expanded local storage permission if prompted. Do not remove the old entry. Installing to another directory can give Chrome a new extension ID.
3. Refresh Testbook and SSC Study in the same Chrome profile. If unpaired, open **Devices → Connect extension & upload mocks** and confirm. Otherwise open **Sync & pairing → Sync uploads & exam labels**. Check an existing mock before scanning another one.
4. For a new profile use Developer mode and Load unpacked on the folder containing manifest.json. On a tablet use only the website. The first browser can be paired from the owner's Supabase SQL editor with `select study.code();`. Generate subsequent codes from Devices. Codes are private, single use and expire after ten minutes.
5. To roll back, replace the extension files with the previous copy and reload the same entry. No database migration is required from v0.8.0. Keep your backups.

## After a mock

Open Solutions with all questions visible. Select the correct exam, click **Analyse full mock** and leave the tab open. A supported paper has four identifiable sections of 25 questions and four answer options. After each section a recognised attempt can resume from the last completed section for seven days. Use the same review link, exam, order and language. Start fresh if any changed. Enrichment scans restart from the beginning. Partial scans can be exported but do not automatically upload as complete tests.

Check the local capture receipt and the matching website record. Missing choices and diagrams are not reconstructed. A score is separate from AI advice. CHSL uses verified +2 and −0.5 outcomes. Other full papers use recorded numeric marks when all outcomes are known. All exams mode omits a pooled score. Correct a category in **Progress → Manage all mocks**, then sync labels in the extension. Use the website for review notes. The extension's old dashboard stays local.

## Practice without a timetable

Choose a category and 5, 10, 20 or 25 questions. Start review prioritises due text questions using peer results, repeated topics, overdue retries, guesses and skipped maths. Incomplete visuals link back to the original review. Use keys 1–4 and Enter outside form fields or tap the options. Pin useful questions. Retry after 1, 3 and 7 days. Four spaced correct responses archive an item. A wrong retry reopens it. Legacy self-marked items remain in the archive. Retention on the same item does not prove topic mastery. Check performance in later mocks.

Review offers calculation, ratio, work, percentage and interest drills. Topics shows suggested classifications and a personal maths-book count. Missing evidence is not the same as an unstudied chapter. Score trends use the scan date if an attempt date is missing. The tutor button copies text to the clipboard and never calls a paid API.

## Recovery and privacy

Export periodically and before changing browsers. Website backups omit device tokens. Restore a Study or extension history backup in Devices. Existing records win, conflicting question order stops the import. Local storage and IndexedDB can still be lost when a profile is removed or browser data is cleared. If offline, keep the same profile until pending changes sync. Resolve conflicting revisions under Devices rather than overwriting both versions. If Supabase pauses, restore the project in the owner dashboard and retry. No paid services or artificial keep-alive jobs are installed.

Each paired browser grants access to the same private workspace. If a device is lost, revoke all pairings by running `delete from study.devices;` in the owner's SQL editor, then reconnect trusted profiles after backing up their local changes. Revocation does not erase offline copies. Do not distribute this personal build as a multi-user app.

## Maintenance

Static website deployment uses vercel.json. For a different owner, provision a separate database with db/setup.sql then db/labels.sql and replace all host references, project URLs, and the publishable key. Never use a service-role key in the client. The extension ZIP is the allowlist in package_extension.py. It contains no mocks or credentials other than the public project key.

Run `node --test tests/{analytics,bridge,category,checkpoint,release,scanner,study,upload}.test.js` from this directory in Bash. The other four tests require the private 118-point report as their first argument. These tests simulate Chrome and the DOM. Recheck a completed review after Testbook changes its layout. Do not use real reports as public test fixtures.
