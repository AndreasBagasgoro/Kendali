import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import jwt from 'jsonwebtoken'; 
import * as repo from '../repository/auth.repository';
import * as usersModule from '../../users';
import { getConfig } from '../../../core/config';
import { eventBus } from '../../../core/events/event-bus';
import { AppError } from '../../../core/errors/app-error';

const JWT_SECRET = getConfig().jwtSecret;
const ACCESS_TOKEN_EXPIRY = '15m';
const REFRESH_TOKEN_EXPIRY_DAYS = 7;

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

  const user = await usersModule.createNewUser({ email: data.email, name: data.name });
  const passwordHash = await argon2.hash(data.password);

  await repo.createAuthIdentity({
    userId: user.userId,
    provider: 'password',
    passwordHash,
    emailAtProvider: data.email,
  });

  const accessToken = generateAccessToken(user.userId);
  const rawRefreshToken = generateRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  await repo.createRefreshToken({
    userId: user.userId,
    tokenHash: hashToken(rawRefreshToken),
    expiresAt,
  });

  eventBus.emit('user.registered', {
    userId: user.userId,
    email: user.email,
    name: user.name,
  });

  return { user, accessToken, refreshToken: rawRefreshToken };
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

// ── Refresh Token ──

export async function refresh(rawRefreshToken: string) {
  const tokenHash = hashToken(rawRefreshToken);
  const storedToken = await repo.findRefreshTokenByHash(tokenHash);

  if (!storedToken || storedToken.expiresAt < new Date()) {
    throw new AppError(401, 'TOKEN_EXPIRED', 'Refresh token tidak valid atau sudah expired');
  }

  const user = await usersModule.getUserById(storedToken.userId);
  if (!user) {
    throw new AppError(401, 'USER_NOT_FOUND', 'User tidak ditemukan');
  }

  // Rotate: revoke token lama, buat baru
  const newRawRefreshToken = generateRefreshToken();
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  const newToken = await repo.createRefreshToken({
    userId: user.userId,
    tokenHash: hashToken(newRawRefreshToken),
    expiresAt,
  });

  await repo.revokeRefreshToken(storedToken.refreshTokenId, newToken.refreshTokenId);

  const accessToken = generateAccessToken(user.userId);
  return { accessToken, refreshToken: newRawRefreshToken };
}

// ── Logout ──

export async function logout(rawRefreshToken: string) {
  if (!rawRefreshToken) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Refresh token wajib diisi');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const storedToken = await repo.findRefreshTokenByHash(tokenHash);

  if (!storedToken) {
    throw new AppError(401, 'INVALID_TOKEN', 'Refresh token tidak valid atau sudah expired');
  }

  await repo.revokeRefreshToken(storedToken.refreshTokenId);
}

export async function logoutAll(rawRefreshToken: string) {
  if (!rawRefreshToken) {
    throw { statusCode: 400, code: 'VALIDATION_ERROR', message: 'Refresh token wajib diisi' };
    throw new AppError(400, 'VALIDATION_ERROR', 'Refresh token wajib diisi');
  }

  const tokenHash = hashToken(rawRefreshToken);
  const storedToken = await repo.findRefreshTokenByHash(tokenHash);

  if (!storedToken) {
    throw { statusCode: 401, code: 'INVALID_TOKEN', message: 'Refresh token tidak valid atau sudah expired' };
    throw new AppError(401, 'INVALID_TOKEN', 'Refresh token tidak valid atau sudah expired');
  }

  await repo.revokeAllUserTokens(storedToken.userId);
}

// ── Get Profile ──

export async function getProfile(userId: string) {
  const user = await usersModule.getUserById(userId);
  if (!user) {
    throw { statusCode: 404, code: 'USER_NOT_FOUND', message: 'User tidak ditemukan' };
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
  await repo.updatePasswordHash(auth.authId, newHash);

  // Revoke semua refresh token setelah ganti password
  await repo.revokeAllUserTokens(userId);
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

export async function linkPasswordProvider(userId: string, password: string) {
  const user = await usersModule.getUserById(userId);
  
  if (!user) {
    throw new AppError(400, 'EMAIL_UNVERIFIED', 'Akun belum terdaftar');
  }

  const userIdentities = await usersModule.getUserIdentities(userId);
  const hashPassword = userIdentities.some((provider) => provider === 'password');

  if (hashPassword) {
    throw new AppError(400, 'ALREADY_LINKED', 'Akun sudah terhubung dengan password' );
  }

  const passwordHash = await argon2.hash(password);
  await repo.createAuthIdentity({
    userId: user.userId,
    provider: 'password',
    passwordHash,
    emailAtProvider: user.email,
  });

  eventBus.emit('user.registered', {
    userId: user.userId,
    email: user.email,
    name: user.name,
  });

  return {
    user,
    accessToken: generateAccessToken(userId),
    refreshToken: generateRefreshToken(),
  }
}
  
