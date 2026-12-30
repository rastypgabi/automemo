export function readConfig(env = process.env) {
  const secret = env.APP_SECRET ?? '';
  if (secret.length < 32) throw new Error('APP_SECRET must have at least 32 characters');
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL is missing');
  const baseUrl = new URL(env.BASE_URL || 'http://localhost:3000');
  return {
    secret,
    databaseUrl: env.DATABASE_URL,
    port: Number(env.PORT) || 3000,
    origin: baseUrl.origin,
    secure: baseUrl.protocol === 'https:',
    // "test" shows the code on the page instead of sending it: only behind a password.
    smsMode: env.SMS_MODE === 'test' ? 'test' : 'off',
  };
}
