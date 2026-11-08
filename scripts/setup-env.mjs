// Prepare only public development configuration; preserve every existing environment file.
import { copyFileSync, existsSync, chmodSync, constants } from 'node:fs';
const managed = process.env.VERCEL || process.env.CI || process.env.NODE_ENV === 'production';
const configured = process.env.NEXT_PUBLIC_SUPABASE_URL || ['.env.local', '.env', '.env.development', '.env.development.local'].some(existsSync);
if (!managed && !configured && existsSync('.env.example')) {
  copyFileSync('.env.example', '.env.local', constants.COPYFILE_EXCL);
  chmodSync('.env.local', 0o600);
  console.log('Prepared public development configuration in .env.local.');
}
