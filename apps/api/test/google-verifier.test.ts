import { generateKeyPairSync } from 'node:crypto';
import { OAuth2Client } from 'google-auth-library';
import jwt from 'jsonwebtoken';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { verifyGoogleIdToken } from '../src/modules/auth/service/google-verifier';

// Token ditandatangani kunci buatan sendiri; hanya pengambilan kunci publik Google yang diganti.
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const certs = { 'kunci-tes': publicKey.export({ type: 'spki', format: 'pem' }).toString() };

const claims = {
  sub: 'google-123',
  email: 'Budi@Gmail.com',
  email_verified: true,
  name: 'Budi',
  picture: 'https://foto.test/budi.png',
};

const sign = (payload: object = claims, options: jwt.SignOptions = {}) =>
  jwt.sign(payload, privateKey, {
    algorithm: 'RS256',
    keyid: 'kunci-tes',
    issuer: 'https://accounts.google.com',
    audience: 'web-client-tes',
    expiresIn: '1h',
    ...options,
  });

const fetchCerts = () => vi.spyOn(OAuth2Client.prototype, 'getFederatedSignonCertsAsync');

beforeEach(() => {
  fetchCerts().mockResolvedValue({ certs } as never);
});
afterEach(() => vi.restoreAllMocks());

it('membaca profil dari token yang sah', async () => {
  expect(await verifyGoogleIdToken(sign())).toEqual({
    providerUserId: 'google-123',
    email: 'budi@gmail.com',
    emailVerified: true,
    name: 'Budi',
    avatarUrl: 'https://foto.test/budi.png',
  });
});

it('memakai bagian depan email bila Google tidak mengirim nama', async () => {
  const profile = await verifyGoogleIdToken(sign({ ...claims, name: undefined }));
  expect(profile.name).toBe('budi');
});

it.each([
  ['untuk aplikasi lain', () => sign(claims, { audience: 'aplikasi-lain' })],
  ['kedaluwarsa', () => sign(claims, { expiresIn: '-1h' })],
  ['bukan dari Google', () => sign(claims, { issuer: 'https://palsu.test' })],
  ['rusak', () => 'bukan-token'],
  ['tanpa email', () => sign({ sub: 'google-123' })],
])('menolak token %s', async (_nama, token) => {
  await expect(verifyGoogleIdToken(token())).rejects.toMatchObject({
    statusCode: 401,
    code: 'OAUTH_FAILED',
  });
});

it('membedakan gangguan jaringan ke Google dari token yang salah', async () => {
  fetchCerts().mockRejectedValue(new Error('Failed to retrieve verification certificates: ENOTFOUND'));
  await expect(verifyGoogleIdToken(sign())).rejects.toMatchObject({
    statusCode: 503,
    code: 'GOOGLE_UNAVAILABLE',
  });
});
