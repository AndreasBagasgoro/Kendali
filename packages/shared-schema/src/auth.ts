import { z } from "zod";

const bodyError = {
    required_error: "Data wajib diisi",
    invalid_type_error: "Format data tidak valid",
}

const text = (label: string) => 
    z.string({
        required_error: `${label} wajib diisi`,
        invalid_type_error: `${label} harus berupa teks`,
    })

const email = text('Email').trim().toLowerCase().max(255, 'Email masksimal 255 karakter').email('Format email tidak valid');

const newPassword = text('Password').min(8, 'Passwrod mminimal 8 karakter');

export const registerSchema = z.object(
  {
    email,
    name: text('Nama').trim().min(1, 'Nama wajib diisi').max(120, 'Nama maksimal 120 karakter'),
    password: newPassword,
  },
  bodyError,
);

export const loginSchema = z.object(
  { email, password: text('Password').min(1, 'Password wajib diisi') },
  bodyError,
);

export const refreshTokenSchema = z.object(
  { refreshToken: text('Refresh token').min(1, 'Refresh token wajib diisi') },
  bodyError,
);

export const googleTokenSchema = z.object(
  { idToken: text("Token Google").min(1, "Token Google wajib diisi") },
  bodyError,
);

export const identityProviderSchema = z.enum(["password", "google", "apple"], {
  message: "Metode login tidak dikenal",
});

export const changePasswordSchema = z.object(
  {
    oldPassword: text('Password lama').min(1, 'Password lama wajib diisi'),
    newPassword,
  },
  bodyError,
);

export const linkPasswordSchema = z.object({ password: newPassword }, bodyError);

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;