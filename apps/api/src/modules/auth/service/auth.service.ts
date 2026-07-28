import * as argon2 from 'argon2';
import * as crypto from 'crypto';
import jwt from 'jsonwebtoken'; 
import * as repo from '../repository/auth.repository';

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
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
  const existing = await repo.findUserByEmail(data.email);
  if (existing) {
    throw { statusCode: 409, code: 'EMAIL_TAKEN', message: 'Email sudah terdaftar' };
  }

  const user = await repo.createUser({ email: data.email, name: data.name });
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

  return { user, accessToken, refreshToken: rawRefreshToken };
}

// ── Login ──

export async function login(data: { email: string; password: string; userAgent?: string; ipAddress?: string }) {
  const user = await repo.findUserByEmail(data.email);
  if (!user) {
    throw { statusCode: 401, code: 'INVALID_CREDENTIALS', message: 'Email atau password salah' };
  }

  const auth = await repo.findAuthByUserId(user.userId, 'password');
  if (!auth || !auth.passwordHash) {
    throw { statusCode: 401, code: 'INVALID_CREDENTIALS', message: 'Email atau password salah' };
  }

  const valid = await argon2.verify(auth.passwordHash, data.password);
  if (!valid) {
    throw { statusCode: 401, code: 'INVALID_CREDENTIALS', message: 'Email atau password salah' };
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
    throw { statusCode: 401, code: 'TOKEN_EXPIRED', message: 'Refresh token tidak valid atau sudah expired' };
  }

  const user = await repo.findUserById(storedToken.userId);
  if (!user) {
    throw { statusCode: 401, code: 'USER_NOT_FOUND', message: 'User tidak ditemukan' };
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
  const tokenHash = hashToken(rawRefreshToken);
  const storedToken = await repo.findRefreshTokenByHash(tokenHash);
  if (storedToken) {
    await repo.revokeRefreshToken(storedToken.refreshTokenId);
  }
}

// ── Get Profile ──

export async function getProfile(userId: string) {
  const user = await repo.findUserById(userId);
  if (!user) {
    throw { statusCode: 404, code: 'USER_NOT_FOUND', message: 'User tidak ditemukan' };
  }
  return user;
}

// ── Change Password ──

export async function changePassword(userId: string, oldPassword: string, newPassword: string) {
  const auth = await repo.findAuthByUserId(userId, 'password');
  if (!auth || !auth.passwordHash) {
    throw { statusCode: 400, code: 'NO_PASSWORD', message: 'Akun tidak menggunakan login password' };
  }

  const valid = await argon2.verify(auth.passwordHash, oldPassword);
  if (!valid) {
    throw { statusCode: 401, code: 'WRONG_PASSWORD', message: 'Password lama salah' };
  }

  const newHash = await argon2.hash(newPassword);
  await repo.updatePasswordHash(auth.authId, newHash);

  // Revoke semua refresh token setelah ganti password
  await repo.revokeAllUserTokens(userId);
}
