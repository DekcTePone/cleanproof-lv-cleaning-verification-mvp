// The form server: checks a demo request and passes it to the storage.
// It never logs or repeats what was typed, and says "saved" only when the storage confirms it.
// It uses standard web requests and answers, so it does not depend on where the site is hosted.
import '../site/scripts/rules.js';

const rules = globalThis.requestRules;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const hidden = /[\p{Cc}\p{Cs}]/u; // Control characters and broken letters.
// Domains reserved for examples and tests. No real person has an email address there.
const reserved = /(?:^|\.)(?:example\.(?:com|net|org)|example|test|invalid)$/i;
const testStorages = ['TEST STORAGE', 'TEST DATABASE'];

const answers = {
  saved: [201, 'Saved in {storage} only. This is not a real request.'],
  'already-saved': [200, 'This request is already in {storage}. It was not saved again. This is not a real request.'],
  unreadable: [400, 'Not saved. The request could not be read.'],
  origin: [403, 'Not saved. Requests are accepted only from this site, opened on this computer.'],
  'not-found': [404, 'There is nothing at this address.'],
  method: [405, 'Not saved. Use POST.'],
  'id-used': [409, 'Not saved. This request ID was already used with other answers.'],
  'too-large': [413, 'Not saved. The request is too large.'],
  type: [415, 'Not saved. Send the request as application/json.'],
  invalid: [422, 'Not saved. Some answers need correcting.'],
  'unknown-fields': [422, 'Not saved. The request has fields that the form does not have.'],
  'not-test-data': [422, 'Not saved. Test mode takes only made-up addresses, such as anna@example.com.'],
  limit: [429, 'Not saved. Too many requests were saved in the last hour. Try again later.'],
  failed: [500, 'Not saved. Something went wrong on the server.'],
  'not-confirmed': [503, 'Not confirmed as saved. You can send the same request again with the same ID.'],
};

export const answer = (code, more = {}) => {
  const [status, message] = answers[code];
  return new Response(JSON.stringify({ saved: status < 300, code, message: message.replace('{storage}', more.storage), ...more }), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      ...(status === 405 && { allow: 'POST' }),
    },
  });
};

// Returns the cleaned answers and what is wrong with them.
const check = (sent) => {
  const request = {};
  const problems = {};
  for (const name of ['id', ...Object.keys(rules)]) {
    const { [name]: value = '' } = sent;
    if (typeof value !== 'string' || hidden.test(name === 'message' ? value.replace(/[\t\r\n]/g, '') : value)) {
      problems[name] = 'invalid';
      continue;
    }
    const text = value.normalize('NFC'); // One spelling for ā, whether typed as one character or as two.
    const problem = name !== 'id' ? rules[name](text) : !text ? 'missing' : uuid.test(text) ? '' : 'invalid';
    if (problem) problems[name] = problem;
    request[name] = name === 'id' ? text.toLowerCase() : text.trim();
  }
  return { request, problems };
};

export const createApp = ({ config, storage }) => {
  if (config.mode !== 'test') throw new Error('This version of the form server has only a test mode.');
  if (!testStorages.includes(storage?.name)) throw new Error(`Test mode works only with ${testStorages.join(' or ')}.`);

  const save = async (request) => {
    let timer;
    const late = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('No answer in time')), config.storageTimeout);
    });
    try {
      return await Promise.race([storage.save(request), late]);
    } catch {
      return 'not-confirmed';
    } finally {
      clearTimeout(timer);
    }
  };

  const handle = async (request) => {
    const { origin, hostname, pathname } = new URL(request.url);
    const header = (name) => request.headers.get(name) ?? '';

    if (pathname !== '/api/request') return answer('not-found');
    if (request.method !== 'POST') return answer('method');
    const ownPage = header('origin') === origin && ['', 'same-origin'].includes(header('sec-fetch-site'));
    if (!config.hosts.includes(hostname) || !ownPage) return answer('origin');
    if (header('content-type').split(';')[0].trim().toLowerCase() !== 'application/json') return answer('type');

    const body = await request.arrayBuffer();
    if (body.byteLength > config.bodyLimit) return answer('too-large');
    let sent;
    try {
      sent = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
    } catch {
      return answer('unreadable');
    }
    if (sent === null || typeof sent !== 'object' || Array.isArray(sent)) return answer('unreadable');
    if (Object.keys(sent).some((name) => name !== 'id' && !Object.hasOwn(rules, name))) return answer('unknown-fields');

    const { request: cleaned, problems } = check(sent);
    if (Object.keys(problems).length) return answer('invalid', { fields: problems });

    if (!reserved.test(cleaned.email.split('@').pop())) return answer('not-test-data');

    const outcome = await save(cleaned);
    if (['saved', 'already-saved'].includes(outcome)) return answer(outcome, { id: cleaned.id, storage: storage.name });
    if (['id-used', 'limit'].includes(outcome)) return answer(outcome);
    console.error(`${storage.name} did not confirm a request, so it was not reported as saved.`);
    return answer('not-confirmed');
  };

  return async (request) => {
    try {
      return await handle(request);
    } catch {
      console.error('The form server failed on a request, so it was not saved.');
      return answer('failed');
    }
  };
};
