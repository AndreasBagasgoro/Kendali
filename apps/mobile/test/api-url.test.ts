import { resolveApiUrl } from '../src/lib/api-url';

const LAMA = 'http://192.168.1.42:3000/api/v1';

describe('alamat API saat pengembangan', () => {
  it('mengikuti alamat laptop yang sedang menjalankan Expo', () => {
    expect(resolveApiUrl(LAMA, '172.16.96.58:8081')).toBe('http://172.16.96.58:3000/api/v1');
    expect(resolveApiUrl('http://10.0.2.2:3000/api/v1', '10.5.0.7:8090')).toBe(
      'http://10.5.0.7:3000/api/v1',
    );
    expect(resolveApiUrl('http://localhost:3000/api/v1', '192.168.0.9:8081')).toBe(
      'http://192.168.0.9:3000/api/v1',
    );
  });

  it('tidak mengubah alamat API yang sudah di-deploy', () => {
    for (const url of ['https://api.kendali.id/api/v1', 'http://api.kendali.id/api/v1']) {
      expect(resolveApiUrl(url, '172.16.96.58:8081')).toBe(url);
    }
  });

  it('memakai alamat di .env bila alamat Expo bukan alamat jaringan lokal', () => {
    for (const host of [undefined, '', '127.0.0.1:8081', 'localhost:8081', 'abc.exp.direct', '8.8.8.8:8081']) {
      expect(resolveApiUrl(LAMA, host)).toBe(LAMA);
    }
  });

  it('memakai localhost di browser, karena API mengizinkan alamat itu', () => {
    expect(resolveApiUrl(LAMA, 'localhost:8081', { isBrowser: true })).toBe(
      'http://localhost:3000/api/v1',
    );
    expect(resolveApiUrl('https://api.kendali.id/api/v1', 'localhost:8081', { isBrowser: true })).toBe(
      'https://api.kendali.id/api/v1',
    );
  });

  it('membuang garis miring di akhir', () => {
    expect(resolveApiUrl('https://api.kendali.id/api/v1//', undefined)).toBe(
      'https://api.kendali.id/api/v1',
    );
  });
});
