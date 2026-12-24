# The public website

`node tools/build-launch.mjs` makes the public website in `dist/launch`: every page in English and in Latvian at its own address, the guides, the sitemap and the visit counter. It needs `launch.local.json` with the real contact details, which stays out of Git. `node tools/preview.mjs launch` shows the result on this computer.

## Adding a guide

Add two files to `launch/guides`, `name.lv.md` and `name.en.md`. The build makes both pages and adds them to the guide lists, the sitemap and the counter. It stops and says where the mistake is if something is wrong.

```
---
address: /lv/uzkopsanas-atskaite/
title: at most 60 characters
description: 70 to 160 characters
button: text of the button that opens the demo
demo: report
updated: 2026-12-24
---

# Heading

First paragraph.
```

- `demo` is optional: `clean-briv`, `clean`, `manager` or `report`. `print: yes` adds a print button for the tables.
- Allowed in the text: `##` headings, paragraphs, lists, tables, `**bold**` and links to `https://` or `/` addresses.
- Write only what is true today. Give a source for every rule or number, and say it when the tool cannot do something yet.

## Counting visits

`visit.js` sends the page and where the visitor came from, `worker.js` adds one to that day's total, and `visits.sql` makes the table. Nothing about the person is stored. A link ending in `?from=linkedin` or `?from=facebook` is counted under that name.
