# CleanProof clickable demo

A throwaway demo for showing cleaning company owners the idea before the real app is built. All data is fictional. There are no accounts and no database: entries stay in the browser they were made in, and QR scanning and location are simulated.

## Build and open

Needs Node.js. From the repository root:

```
node demo/build.mjs
```

Then open `demo/index.html` in a browser. It loads two libraries and its screen fonts from the internet.

If you host the demo, the QR codes use the address it is served from. If it is hosted inside another page's frame, pass the address when building: `node demo/build.mjs https://your-address`.

## Files

- `src.html`: the demo itself. Edit this one, not `index.html`.
- `build.mjs`: embeds the PDF fonts and writes `index.html`, which is not saved in Git.
- `fonts/`: Sofia Sans, cut down to Latin, Latvian and Cyrillic letters so the PDF shows them correctly. Licensed under `fonts/OFL.txt`.
- `samples/`: example client reports in Latvian and English.
