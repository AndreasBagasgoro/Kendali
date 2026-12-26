import * as dotenv from 'dotenv';

export interface AppConfig {
  databaseUrl: string;
  jwtSecret: string;
  /** Client ID Web dari Google Console; kosong berarti login Google nonaktif. */
  googleWebClientId: string;
  port: number;
  isProduction: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const databaseUrl = env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL wajib diisi');
  }

  const jwtSecret = env.JWT_SECRET;
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET wajib diisi, minimal 32 karakter');
  }

  return {
    databaseUrl,
    jwtSecret,
    googleWebClientId: env.GOOGLE_CLIENT_ID ?? '',
    port: Number(env.PORT) || 3000,
    isProduction: env.NODE_ENV === 'production',
  };
}

let cached: AppConfig | undefined;

/** Konfigurasi proses ini. File .env tidak menimpa variabel yang sudah ada. */
export function getConfig(): AppConfig {
  if (!cached) {
    dotenv.config({ quiet: true });
    cached = loadConfig(process.env);
  }
  return cached;
}
