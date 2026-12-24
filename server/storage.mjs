// TEST STORAGE. It keeps made-up requests in memory: nothing is written to disk,
// and everything is gone when the preview stops. A real database gets a file of its own.

// Domains reserved for examples and tests. No real person has an email address there.
const reserved = /(?:^|\.)(?:example\.(?:com|net|org)|example|test|invalid)$/i;

export const createTestStorage = () => {
  const requests = new Map();
  let failing = false;

  return {
    name: 'TEST STORAGE',

    // Tells what happened: 'saved', 'already-saved', 'id-used' or 'not-test-data'.
    async save(request) {
      if (failing) throw new Error('Simulated storage failure');
      if (!reserved.test(request.email.split('@').pop())) return 'not-test-data';
      const answers = JSON.stringify(request);
      const earlier = requests.get(request.id);
      if (earlier !== undefined) return earlier === answers ? 'already-saved' : 'id-used';
      requests.set(request.id, answers);
      return 'saved';
    },

    // Removes every request and tells how many there were.
    clear() {
      const { size } = requests;
      requests.clear();
      return size;
    },

    // Turns the simulated failure on or off.
    fail(on) {
      failing = on;
    },
  };
};
