// The rules for the demo request form. The form server uses this file.
// form.js still has its own copy, until the form is connected to the server.
// Each rule returns what is wrong, or '' when the answer is fine.
globalThis.requestRules = (() => {
  const part = '[^\\s@.,;:<>()"\\\\[\\]]+';
  const label = '[\\p{L}\\p{N}](?:[\\p{L}\\p{N}-]*[\\p{L}\\p{N}])?';
  const email = new RegExp(`^${part}(?:\\.${part})*@(?:${label}\\.)+(?:\\p{L}{2,}|xn--[a-z0-9-]+)$`, 'iu');
  const oneOf = (...answers) => (value) => (['', ...answers].includes(value) ? '' : 'choice');

  return {
    company: (value) => (!value.trim() ? 'missing' : value.trim().length > 150 ? 'long' : ''),
    email: (value) => (!value.trim() ? 'missing' : value.length > 254 || !email.test(value.trim()) ? 'invalid' : ''),
    interest: oneOf('demo', 'test', 'buy'),
    locations: oneOf('5', '25', '75', 'more'),
    country: oneOf('lv', 'lt', 'ee', 'other'),
    message: (value) => (value.length > 1000 ? 'long' : ''),
  };
})();
