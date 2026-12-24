# CleanProof

Proof that a building was cleaned, for small cleaning companies: the cleaner scans a QR code at the entrance, ticks off the tasks and adds photos, and the client gets one PDF report a month.

**Website:** [cleanproof-lv.pages.dev](https://cleanproof-lv.pages.dev/) · **Latviski:** [cleanproof-lv.pages.dev/lv](https://cleanproof-lv.pages.dev/lv/) · **Demo without sign-up:** [cleanproof-lv.pages.dev/demo](https://cleanproof-lv.pages.dev/demo/)

![A CleanProof cleaning report and the cleaner's phone screen](site/assets/images/og-image.jpg)

## What works today

- A demo with a made-up company: QR code for each building, task list, photos, start and finish times, the manager's day and a monthly PDF report. The cleaner's screen is in Latvian, Russian and English.
- The website in Latvian and English.
- Free guides for cleaning companies, with checklists to print: [Latvian](https://cleanproof-lv.pages.dev/lv/padomi/), [English](https://cleanproof-lv.pages.dev/en/guides/).

CleanProof is still being built. You can't add your own buildings yet, there are no accounts, phones don't share data, the location check is only simulated, and nothing is on sale.

## What is in the project

| Folder | What it is |
| --- | --- |
| `demo` | The demo ([how to build it](demo/README.md)) |
| `site` | The website in English with Latvian texts |
| `launch` | The guides, privacy notice and visit counter ([how to add a guide](launch/README.md)) |
| `tools` | Builds, checks and previews the website |
| `server`, `database` | Groundwork for a demo request form, tested locally and not in use |

It is plain HTML, CSS and JavaScript. The tools need Node.js 22 and no installed packages:

```
node tools/build-site.mjs
node tools/preview.mjs
```
