// Settings of the form server. No keys or passwords belong here.
export const config = Object.freeze({
  mode: 'test', // The only mode that exists so far. Nothing here can accept real requests.
  hosts: ['localhost', '127.0.0.1'], // The form may be sent only from pages opened on this computer.
  bodyLimit: 16 * 1024, // Bytes. The longest allowed answers fit even when every letter is escaped.
  storageTimeout: 5000, // Milliseconds. After this, a request counts as not confirmed.
});
