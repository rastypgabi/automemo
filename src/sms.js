// The real provider is not chosen yet; it will be another branch here, with its key in .env.
export function createSms(mode) {
  const shown = new Map(); // test mode only: login token → code
  return {
    mode,
    async sendCode(phone, code, token) {
      if (mode !== 'test') throw new Error('no SMS provider is set up');
      shown.set(token, code);
      setTimeout(() => shown.delete(token), 10 * 60_000).unref();
    },
    testCode: (token) => (mode === 'test' ? shown.get(token) : undefined),
  };
}
