import { OAuth2Client } from 'google-auth-library';
import { getConfig } from '../../../core/config';
import { AppError } from '../../../core/errors/app-error';

export interface GoogleProfile {
  /** ID akun Google (`sub`), tidak berubah walau email diganti. */
  providerUserId: string;
  email: string;
  emailVerified: boolean;
  name: string;
  avatarUrl: string;
}

const client = new OAuth2Client();
const invalidToken = () => new AppError(401, 'OAUTH_FAILED', 'Token Google tidak valid');

/** Memastikan token benar-benar dibuat Google untuk aplikasi ini, lalu membaca profilnya. */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleProfile> {
  const audience = getConfig().googleWebClientId;
  if (!audience) {
    throw new AppError(503, 'GOOGLE_UNAVAILABLE', 'Login Google belum dikonfigurasi');
  }

  const payload = await client
    .verifyIdToken({ idToken, audience })
    .then((ticket) => ticket.getPayload())
    .catch((error: Error) => {
      if (error.message.startsWith('Failed to retrieve verification certificates')) {
        throw new AppError(503, 'GOOGLE_UNAVAILABLE', 'Google tidak dapat dihubungi. Coba lagi.');
      }
      throw invalidToken();
    });

  if (!payload?.email) throw invalidToken();

  const email = payload.email.toLowerCase();
  return {
    providerUserId: payload.sub,
    email,
    emailVerified: payload.email_verified === true,
    name: (payload.name?.trim() || email.split('@')[0]).slice(0, 120),
    avatarUrl: payload.picture ?? '',
  };
}
