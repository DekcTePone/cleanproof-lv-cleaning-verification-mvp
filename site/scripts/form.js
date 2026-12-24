// Demo request form, local preview only. It checks the answers and clears them:
// nothing is sent, and nothing is saved in the browser.
(() => {
  const form = document.getElementById('request');
  const done = document.getElementById('request-done');
  const field = (name) => document.getElementById(`request-${name}`);

  // Anywhere except this computer the form stays closed, so nobody types real details into a preview.
  const local = location.protocol === 'file:' || ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (!local) return;

  const part = '[^\\s@.,;:<>()"\\\\[\\]]+';
  const label = '[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]*[\\p{L}\\p{N}])?';
  const email = new RegExp(`^${part}(?:\\.${part})*@(?:${label}\\.)+(?:\\p{L}{2,}|xn--[a-z0-9-]+)$`, 'iu');
  const oneOf = (...answers) => (value) => (['', ...answers].includes(value) ? '' : 'choice');

  // Each rule returns what is wrong, or '' when the answer is fine.
  const rules = {
    company: (value) => (!value.trim() ? 'missing' : value.trim().length > 150 ? 'long' : ''),
    email: (value) => (!value.trim() ? 'missing' : value.length > 254 || !email.test(value.trim()) ? 'invalid' : ''),
    interest: oneOf('demo', 'test', 'buy'),
    locations: oneOf('5', '25', '75', 'more'),
    country: oneOf('lv', 'lt', 'ee', 'other'),
    message: (value) => (value.length > 1000 ? 'long' : ''),
  };
  const names = Object.keys(rules);

  const check = (name) => {
    const element = field(name);
    const problem = rules[name](element.value);
    for (const error of element.parentElement.querySelectorAll('.error')) error.hidden = error.id !== `request-${name}-${problem}`;
    element.setAttribute('aria-invalid', String(Boolean(problem)));
    const notes = [name === 'message' && 'request-hint', problem && `request-${name}-${problem}`].filter(Boolean);
    if (notes.length) element.setAttribute('aria-describedby', notes.join(' '));
    else element.removeAttribute('aria-describedby');
    return !problem;
  };
  const count = () => {
    const { length } = field('message').value;
    const counter = document.getElementById('request-count');
    counter.textContent = length;
    counter.parentElement.classList.toggle('over', length > 1000);
  };

  form.addEventListener('input', (event) => {
    if (event.target.getAttribute('aria-invalid') === 'true') check(event.target.id.replace('request-', ''));
    count();
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (form.hidden) return; // A double click or a second Enter must not count as another request.
    const wrong = names.filter((name) => !check(name));
    if (wrong.length) {
      field(wrong[0]).focus();
      return;
    }
    form.reset();
    count();
    form.hidden = true;
    done.hidden = false;
    done.focus();
  });
  document.getElementById('request-again').addEventListener('click', () => {
    done.hidden = true;
    form.hidden = false;
    field('company').focus();
  });

  document.getElementById('request-closed').hidden = true;
  document.getElementById('request-local').hidden = false;
  form.querySelector('fieldset').disabled = false;
  addEventListener('pageshow', count);
})();
