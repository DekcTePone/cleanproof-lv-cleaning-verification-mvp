// The database for demo requests, reached through Supabase's web interface.
// Nothing uses this file yet: the preview keeps requests in memory (storage.mjs).
// database/setup.sql must be run in the project first.

const project = /^https:\/\/[a-z0-9]+\.supabase\.co\/?$/;
const local = /^http:\/\/(?:localhost|127\.0\.0\.1):\d+\/?$/; // For tests on this computer.
const outcomes = ['saved', 'already-saved', 'id-used', 'limit'];

export const createDatabaseStorage = ({ url, key, timeout }) => {
  // The messages name the setting, never its value.
  if (!project.test(url) && !local.test(url)) {
    throw new Error('SUPABASE_URL must look like https://yourproject.supabase.co');
  }
  if (!/^sb_secret_[\w-]+$/.test(key)) {
    throw new Error('SUPABASE_SECRET_KEY must be a secret key, which starts with sb_secret_');
  }
  const address = new URL('/rest/v1/rpc/save_demo_request', url);

  return {
    name: 'TEST DATABASE', // The form server has only a test mode so far.

    // Tells what happened: 'saved', 'already-saved', 'id-used' or 'limit'. Anything else is an error.
    async save({ id, company, email, interest, locations, country, message }) {
      const response = await fetch(address, {
        method: 'POST',
        headers: { apikey: key, 'content-type': 'application/json' },
        body: JSON.stringify({ id, company, email, interest, locations, country, message }),
        redirect: 'error', // The key and the answers go to this address and no other.
        signal: AbortSignal.timeout(timeout),
      });
      const outcome = response.status === 200 ? await response.json().catch(() => '') : '';
      if (!outcomes.includes(outcome)) throw new Error(`The database did not confirm the request (${response.status})`);
      return outcome;
    },
  };
};
