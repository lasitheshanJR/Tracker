import { jsonResponse } from './_lib/auth';

export async function GET(): Promise<Response> {
  return jsonResponse({
    status: 'ok',
    service: 'lankalife-vault-api',
    zeroKnowledge: true,
    databaseConfigured: Boolean(process.env.DATABASE_URL),
    authConfigured: Boolean(process.env.VAULT_API_TOKEN && process.env.VAULT_API_TOKEN.length >= 16),
    timestamp: new Date().toISOString(),
  });
}
