import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import jwt from 'jsonwebtoken'; 
import * as repo from '../repository/auth.repository';
import * as usersModule from '../../users';
import { getConfig } from '../../../core/config';
import { eventBus } from '../../../core/events/event-bus';
import { db, type DbExecutor } from '../../../core/database/client';
import { isUniqueViolation } from '../../../core/database/errors';
import { AppError } from '../../../core/errors/app-error';

const JWT_SECRET = getConfig().jwtSecret;
const ACCESS_TOKEN_EXPIRY = '15m';
const REFRESH_TOKEN_EXPIRY_DAYS = 7;
/** Token yang baru diganti masih boleh dicoba lagi, karena responsnya bisa hilang di jaringan. */
const ROTATION_RETRY_MS = 60_000;

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function generateAccessToken(userId: string): string {
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: ACCESS_TOKEN_EXPIRY });
}

function generateRefreshToken(): string {
  return crypto.randomBytes(40).toString('hex');
}

export function verifyAccessToken(token: string): { sub: string } {
  return jwt.verify(token, JWT_SECRET) as { sub: string };
}

// ── Register ──

export async function register(data: { email: string; name: string; password: string }) {
  const existing = await usersModule.getUserByEmail(data.email);
  if (existing) {
    throw new AppError(409, 'EMAIL_TAKEN', 'Email sudah terdaftar');
  }

  const passwordHash = await argon2.hash(data.password);
  const rawRefreshToken = generateRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  // Satu transaksi: bila salah satu langkah gagal, tidak ada data yang tersisa.
  const user = await db
    .transaction(async (tx) => {
      const newUser = await usersModule.createNewUser({ email: data.email, name: data.name }, tx);
      await repo.createAuthIdentity({
        userId: newUser.userId,
        provider: 'password',
        passwordHash,
        emailAtProvider: data.email,
      }, tx);
      await repo.createRefreshToken({
        userId: newUser.userId,
        tokenHash: hashToken(rawRefreshToken),
        expiresAt,
      }, tx);
      return newUser;
    })
    .catch((error: unknown) => {
      // Pendaftaran lain dengan email yang sama selesai lebih dulu.
      if (isUniqueViolation(error)) {
        throw new AppError(409, 'EMAIL_TAKEN', 'Email sudah terdaftar');
      }
      throw error;
    });

  eventBus.emit('user.registered', {
    userId: user.userId,
    email: user.email,
    name: user.name,
  });

  return { user, accessToken: generateAccessToken(user.userId), refreshToken: rawRefreshToken };
}

// ── Login ──

export async function login(data: { email: string; password: string; userAgent?: string; ipAddress?: string }) {
  const user = await usersModule.getUserByEmail(data.email);
  if (!user) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau password salah');
  }

  const auth = await repo.findAuthByUserId(user.userId, 'password');
  if (!auth || !auth.passwordHash) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau password salah');
  }

  const valid = await argon2.verify(auth.passwordHash, data.password);
  if (!valid) {
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Email atau password salah');
  }

  const accessToken = generateAccessToken(user.userId);
  const rawRefreshToken = generateRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  await repo.createRefreshToken({
    userId: user.userId,
    tokenHash: hashToken(rawRefreshToken),
    expiresAt,
    userAgent: data.userAgent,
    ipAddress: data.ipAddress,
  });

  return { user, accessToken, refreshToken: rawRefreshToken };
}

// ── Sesi ──

type Session = NonNullable<Awaited<ReturnType<typeof repo.findRefreshTokenByHash>>>;
type SessionLookup =
  | { status: 'active'; session: Session }
  | { status: 'invalid' }
  | { status: 'reused' };

/**
 * Mencari sesi aktif milik sebuah refresh token.
 * Token yang diganti kurang dari 60 detik lalu diikuti sampai penggantinya yang terbaru.
 */
async function findSession(tokenHash: string, tx: DbExecutor): Promise<SessionLookup> {
  let token = await repo.findRefreshTokenByHash(tokenHash, tx);

  if (token?.revokedAt && token.replacedByTokenId) {
    const elapsed = Date.now() - token.revokedAt.getTime();
    if (elapsed > ROTATION_RETRY_MS) return { status: 'reused' };
  }
  while (token?.revokedAt && token.replacedByTokenId) {
    token = await repo.findRefreshTokenById(token.replacedByTokenId, tx);
  }

  if (!token || token.revokedAt || token.expiresAt < new Date()) return { status: 'invalid' };
  return { status: 'active', session: token };
}

/** Menjalankan perubahan sesi secara bergantian untuk satu pengguna. */
async function withSession<T>(
  rawRefreshToken: string,
  action: (lookup: SessionLookup, userId: string, tx: DbExecutor) => Promise<T>,
): Promise<T | null> {
  const tokenHash = hashToken(rawRefreshToken);
  const known = await repo.findRefreshTokenByHash(tokenHash);
  if (!known) return null;

  return db.transaction(async (tx) => {
    await repo.lockUserSessions(known.userId, tx);
    return action(await findSession(tokenHash, tx), known.userId, tx);
  });
}

export async function refresh(rawRefreshToken: string) {
  const result = await withSession(rawRefreshToken, async (lookup, userId, tx) => {
    if (lookup.status === 'reused') {
      // Token lama muncul lagi: kemungkinan dicuri, jadi semua sesi dicabut.
      await repo.revokeAllUserTokens(userId, tx);
      return null;
    }
    if (lookup.status === 'invalid') return null;

    const { session } = lookup;
    const newRawRefreshToken = generateRefreshToken();
    const newToken = await repo.createRefreshToken({
      userId,
      tokenHash: hashToken(newRawRefreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000),
      userAgent: session.userAgent ?? undefined,
      ipAddress: session.ipAddress ?? undefined,
    }, tx);
    await repo.revokeRefreshToken(session.refreshTokenId, newToken.refreshTokenId, tx);

    return { accessToken: generateAccessToken(userId), refreshToken: newRawRefreshToken };
  });

  // Dilempar di luar transaksi supaya pencabutan sesi di atas tidak ikut batal.
  if (!result) {
    throw new AppError(401, 'TOKEN_EXPIRED', 'Refresh token tidak valid atau sudah expired');
  }
  return result;
}

export async function logout(rawRefreshToken: string): Promise<void> {
  const done = await withSession(rawRefreshToken, async (lookup, _userId, tx) => {
    if (lookup.status !== 'active') return false;
    await repo.revokeRefreshToken(lookup.session.refreshTokenId, null, tx);
    return true;
  });
  if (!done) {
    throw new AppError(401, 'INVALID_TOKEN', 'Refresh token tidak valid atau sudah expired');
  }
}

export async function logoutAll(rawRefreshToken: string): Promise<void> {
  const done = await withSession(rawRefreshToken, async (lookup, userId, tx) => {
    if (lookup.status !== 'active') return false;
    await repo.revokeAllUserTokens(userId, tx);
    return true;
  });
  if (!done) {
    throw new AppError(401, 'INVALID_TOKEN', 'Refresh token tidak valid atau sudah expired');
  }
}

// ── Get Profile ──

export async function getProfile(userId: string) {
  const user = await usersModule.getUserById(userId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan');
  }
  return user;
}

export async function getUserProviders(userId: string) {
  return repo.findAllProvidersByUserId(userId);
}

// ── Change Password ──

export async function changePassword(userId: string, oldPassword: string, newPassword: string) {
  const auth = await repo.findAuthByUserId(userId, 'password');
  if (!auth || !auth.passwordHash) {
    throw new AppError(400, 'NO_PASSWORD', 'Akun tidak menggunakan login password');
  }

  const valid = await argon2.verify(auth.passwordHash, oldPassword);
  if (!valid) {
    throw new AppError(401, 'WRONG_PASSWORD', 'Password lama salah');
  }

  const newHash = await argon2.hash(newPassword);
  await db.transaction(async (tx) => {
    await repo.lockUserSessions(userId, tx);
    await repo.updatePasswordHash(auth.authId, newHash, tx);
    await repo.revokeAllUserTokens(userId, tx);
  });
}

// ── Google OAuth Callback Handler ──
export async function googleCallbackHandler(googleTokenResponse: any, ipAddress?: string, userAgent?: string) {
  const accessTokenString = googleTokenResponse.token?.access_token || googleTokenResponse.access_token;

  const response = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${accessTokenString}` },
  });
  
  if (!response.ok) {
    throw new AppError(401, 'OAUTH_FAILED', 'Gagal mengambil data dari Google');
  }
  
  const googleUser = (await response.json()) as any;
  const providerUserId = googleUser.id;
  const email = googleUser.email;
  const isEmailVerified = googleUser.verified_email;
  const name = googleUser.name;

  // 2. Cek apakah Auth Identity sudah ada
  let authIdentity = await repo.findAuthByProviderId('google', providerUserId);
  let userId: string;

  if (authIdentity) {
    userId = authIdentity.userId;
  } else {
    // 3. Jika Identity Google belum ada, cek berdasarkan Email
    const existingUser = await usersModule.getUserByEmail(email);
    
    if (existingUser) {
      if (!isEmailVerified) {
        throw new AppError(400, 'EMAIL_UNVERIFIED', 'Email Google belum terverifikasi, silakan login manual dan tautkan akun.');
      }
      // Auto-link: Email ada dan terverifikasi -> tambahkan Google ke user yang sama
      userId = existingUser.userId;
      await repo.createAuthIdentity({
        userId,
        provider: 'google',
        providerUserId,
        emailAtProvider: email,
      });
    } else {
      // 4. Jika User belum ada sama sekali -> Buat User baru & Auth Identity Google
      const newUser = await usersModule.createNewUser({ email, name, });
      userId = newUser.userId;
      await repo.createAuthIdentity({
        userId,
        provider: 'google',
        providerUserId,
        emailAtProvider: email,
      });

      // Emit event (hanya jika mendaftar sebagai user baru)
      eventBus.emit('user.registered', { userId: newUser.userId, email: newUser.email, name: newUser.name});
    }
  }

  // 5. Generate Token Lokal
  const user = await usersModule.getUserById(userId);
  if (!user) throw new AppError(500, 'USER_NOT_FOUND', 'Gagal mendapatkan data user setelah login' );

  const accessToken = generateAccessToken(userId);
  const refreshTokenString = crypto.randomBytes(40).toString('hex');
  const tokenHash = hashToken(refreshTokenString);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 hari

  await repo.createRefreshToken({ userId, tokenHash, expiresAt, ipAddress, userAgent });

  return { user, accessToken, refreshToken: refreshTokenString };
}

export async function linkPasswordProvider(userId: string, password: string): Promise<void> {
  const user = await usersModule.getUserById(userId);
  if (!user) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User tidak ditemukan');
  }

  const passwordHash = await argon2.hash(password);
  try {
    await repo.createAuthIdentity({
      userId,
      provider: 'password',
      passwordHash,
      emailAtProvider: user.email,
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new AppError(400, 'ALREADY_LINKED', 'Akun sudah terhubung dengan password');
    }
    throw error;
  }
}
