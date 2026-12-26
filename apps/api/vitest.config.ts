import { defineConfig } from 'vitest/config';
import { TEST_DATABASE_URL } from './test/env';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['./test/global-setup.ts'],
    setupFiles: ['./test/setup.ts'],
    // Semua file tes berbagi satu database, jadi harus berurutan.
    fileParallelism: false,
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: TEST_DATABASE_URL,
      JWT_SECRET: 'rahasia-khusus-tes-0123456789-abcdef',
      GOOGLE_CLIENT_ID: 'web-client-tes',
    },
  },
});
