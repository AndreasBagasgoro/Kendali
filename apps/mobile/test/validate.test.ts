import { registerSchema } from '@kendali/shared-schema';
import { validate } from '../src/lib/validate';

test('memakai aturan yang sama dengan API', () => {
  expect(
    validate(registerSchema, { name: ' Budi ', email: ' BUDI@Contoh.com ', password: 'rahasia123' }),
  ).toEqual({
    data: { name: 'Budi', email: 'budi@contoh.com', password: 'rahasia123' },
    errors: null,
  });
});

test('memberi satu pesan untuk setiap kolom yang salah', () => {
  const { data, errors } = validate(registerSchema, { name: '', email: 'bukan-email', password: 'a' });
  expect(data).toBeNull();
  expect(errors).toEqual({
    name: 'Nama wajib diisi',
    email: 'Format email tidak valid',
    password: expect.stringContaining('8 karakter'),
  });
});
