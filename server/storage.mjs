// TEST STORAGE. It keeps made-up requests in memory: nothing is written to disk,
// and everything is gone when the preview stops. The database has a file of its own, database.mjs.

export const createTestStorage = () => {
  const requests = new Map();
  let failing = false;

  return {
    name: 'TEST STORAGE',

    // Tells what happened: 'saved', 'already-saved' or 'id-used'.
    async save(request) {
      if (failing) throw new Error('Simulated storage failure');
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
