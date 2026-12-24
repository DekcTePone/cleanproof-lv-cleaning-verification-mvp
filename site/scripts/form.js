// Demo request form, for this computer only. It sends made-up answers to the local test server
// (tools/preview.mjs) and says "saved" only when the server confirms it.
// Opened straight from disk there is no server: the form then checks the answers and sends nothing.
// Nothing is saved in the browser.
(() => {
  const form = document.getElementById('request');
  const fieldset = form.querySelector('fieldset');
  const field = (name) => document.getElementById(`request-${name}`);

  // Anywhere except this computer the form stays closed, so nobody types real details into a preview.
  const fromDisk = location.protocol === 'file:';
  if (!fromDisk && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return;

  const done = field(fromDisk ? 'done' : 'saved');
  const rules = globalThis.requestRules;
  const names = Object.keys(rules);

  // Text pasted from a spreadsheet or PDF can hold invisible characters, which the server refuses.
  const read = (name) => field(name).value.replace(name === 'message' ? /(?![\t\n])[\p{Cc}\p{Cs}]/gu : /[\p{Cc}\p{Cs}]/gu, ' ');

  // Shows one problem beside its field, or none. Returns whether a message is shown.
  const show = (name, problem) => {
    const element = field(name);
    let shown = false;
    for (const error of element.parentElement.querySelectorAll('.error')) {
      error.hidden = error.id !== `request-${name}-${problem}`;
      shown ||= !error.hidden;
    }
    element.setAttribute('aria-invalid', String(shown));
    const notes = [name === 'message' && 'request-hint', shown && `request-${name}-${problem}`].filter(Boolean);
    if (notes.length) element.setAttribute('aria-describedby', notes.join(' '));
    else element.removeAttribute('aria-describedby');
    return shown;
  };
  const check = (name) => show(name, rules[name](read(name)));
  const count = () => {
    const { length } = field('message').value;
    const counter = field('count');
    counter.textContent = length;
    counter.parentElement.classList.toggle('over', length > 1000);
  };

  // The same answers keep their ID, so trying again after a lost reply cannot save them twice.
  let last = {};

  // Returns whether the server confirmed the request, and any problems it found.
  const send = async () => {
    const answers = Object.fromEntries(names.map((name) => [name, read(name)]));
    const text = JSON.stringify(answers);
    if (last.text !== text) last = { text, id: crypto.randomUUID() };
    try {
      const response = await fetch('/api/request', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: last.id, ...answers }),
        signal: AbortSignal.timeout(10000),
      });
      const reply = await response.json();
      return {
        saved: response.ok && reply.saved === true && reply.id === last.id,
        problems: reply.code === 'not-test-data' ? { email: 'test' } : reply.fields ?? {},
      };
    } catch {
      return { saved: false, problems: {} }; // No reply, or one that makes no sense.
    }
  };

  form.addEventListener('input', (event) => {
    if (event.target.getAttribute('aria-invalid') === 'true') check(event.target.id.replace('request-', ''));
    count();
  });
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.hidden || fieldset.disabled) return; // A double click or a second Enter must not count as another request.
    field('failed').hidden = true;
    const wrong = names.filter(check);
    if (wrong.length) {
      field(wrong[0]).focus();
      return;
    }
    if (!fromDisk) {
      fieldset.disabled = true;
      field('sending').hidden = false;
      const { saved, problems } = await send();
      fieldset.disabled = false;
      field('sending').hidden = true;
      if (!saved) {
        const refused = names.filter((name) => problems[name] && show(name, problems[name]));
        field('failed').hidden = refused.length > 0;
        field(refused[0] ?? 'failed').focus();
        return;
      }
      last = {};
    }
    form.reset();
    count();
    form.hidden = true;
    done.hidden = false;
    done.focus();
  });
  done.querySelector('button').addEventListener('click', () => {
    done.hidden = true;
    form.hidden = false;
    field('company').focus();
  });

  field('closed').hidden = true;
  field(fromDisk ? 'local' : 'test').hidden = false;
  fieldset.disabled = false;
  addEventListener('pageshow', count);
})();
