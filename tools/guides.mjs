// Reads launch/guides: one file per page and language, such as checklist.lv.md. Used by build-launch.mjs.
// The first lines give the address, title, description, button and date; the text below them is simple Markdown:
// one "# " heading, "## " headings, paragraphs, "- " and "1. " lists, tables, **bold** and [links](https://...).
// Anything else, or a page without its twin in the other language, is reported instead of published.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const inline = (text) => escape(text)
  .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
  .replace(/\[([^\]]+)\]\((https:\/\/[^\s()]+|\/[^\s()]*)\)/g, '<a href="$2">$1</a>');

const list = (tag, lines, mark) => `<${tag}>\n${lines.map((line) => `  <li>${inline(line.replace(mark, ''))}</li>`).join('\n')}\n</${tag}>`;
const table = (lines) => {
  const [head, , ...rows] = lines.map((line) => line.slice(1, -1).split('|').map((cell) => inline(cell.trim())));
  return `<div class="table">\n  <table>\n    <thead><tr>${head.map((cell) => `<th scope="col">${cell}</th>`).join('')}</tr></thead>\n    <tbody>\n${
    rows.map((row) => `      <tr>${row.map((cell) => `<td>${cell}</td>`).join('')}</tr>`).join('\n')}\n    </tbody>\n  </table>\n</div>`;
};
const block = (text) => {
  const lines = text.split('\n');
  if (/^## \S/.test(text) && lines.length === 1) return `<h2>${inline(text.slice(3))}</h2>`;
  if (lines.every((line) => /^- \S/.test(line))) return list('ul', lines, /^- /);
  if (lines.every((line) => /^\d+\. \S/.test(line))) return list('ol', lines, /^\d+\. /);
  if (lines.length > 2 && lines.every((line) => /^\|.*\|$/.test(line)) && /^\|(?:-+\|)+$/.test(lines[1])
    && new Set(lines.map((line) => line.split('|').length)).size === 1) return table(lines);
  // Signs of Markdown that is not understood here. In a paragraph they would be shown to visitors as they are.
  if (/^(?:[#>|*+-]|\d+\. )|!\[|`/m.test(text) || /\*\*|\]\(/.test(text.replace(/\*\*[^*]+\*\*|\[[^\]]+\]\((?:https:\/\/|\/)[^\s()]*\)/g, ''))) return null;
  return `<p>${inline(lines.join(' '))}</p>`;
};

export function readGuides(folder, read) {
  const problems = [];
  const guides = [];
  for (const file of readdirSync(folder).filter((name) => !name.startsWith('.')).sort()) {
    const wrong = (message) => problems.push(`launch/guides/${file}: ${message}`);
    const [, name, lang] = file.match(/^([a-z0-9-]+)\.(en|lv)\.md$/) ?? [];
    if (!name) { wrong('name it like checklist.lv.md or checklist.en.md'); continue; }
    const [, top, heading, text] = read(folder, file).match(/^---\n([\s\S]*?)\n---\n# ([^\n]+)\n\n([\s\S]+)$/) ?? [];
    if (!top) { wrong('it needs the lines between "---", then "# " and the heading, then the text'); continue; }
    const about = Object.fromEntries(top.split('\n').map((line) => [line.split(': ')[0], line.slice(line.indexOf(': ') + 2).trim()]));
    const { address, title, description, button, demo = '', updated } = about;
    if (!new RegExp(`^/${lang}/[a-z0-9]+(?:-[a-z0-9]+)*/$`).test(address)) wrong(`address: write it like /${lang}/some-words/`);
    // Search results cut longer ones off.
    if (!title || title.length > 60) wrong(`title: 60 characters at most, now ${title?.length ?? 0}`);
    if (!(description?.length >= 70 && description.length <= 160)) wrong(`description: 70 to 160 characters, now ${description?.length ?? 0}`);
    if (!button) wrong('button: write the text of the button that opens the demo');
    if (!/^[a-z-]*$/.test(demo)) wrong('demo: write the part after # in the demo address, or leave the line out');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(updated) || Number.isNaN(Date.parse(updated))) wrong('updated: write a date like 2026-12-24');
    const blocks = text.trim().split(/\n{2,}/).map((part) => [part, block(part)]);
    for (const [part, html] of blocks) if (html === null) wrong(`this is not understood: ${part.slice(0, 60)}`);
    // On a page that can be printed, only the tables with the heading above them go on paper.
    const [intro, ...rest] = blocks.map(([, html]) => html ?? '');
    const body = about.print === 'yes'
      ? rest.join('\n').replace(/<h2>[^\n]*<\/h2>\n<div class="table">[\s\S]*?<\/div>/g, '<section class="sheet">\n$&\n</section>') : rest.join('\n');
    guides.push({ name, lang, address, title, description, button, demo, updated, print: about.print === 'yes', heading: inline(heading), intro, body });
  }
  for (const guide of guides) {
    const says = (message) => problems.push(`launch/guides/${guide.name}.${guide.lang}.md: ${message}`);
    if (!guides.some((other) => other.name === guide.name && other.lang !== guide.lang)) says('the same page in the other language is missing');
    for (const key of ['address', 'title', 'description']) if (guides.some((other) => other !== guide && other[key] === guide[key])) says(`another page has the same ${key}`);
  }
  return { guides, problems };
}
