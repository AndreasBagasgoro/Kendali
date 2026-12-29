const PRIVATE_IPV4 = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+$/;

const isLocalHost = (host: string) =>
  host === 'localhost' || host.startsWith('127.') || PRIVATE_IPV4.test(host);

/**
 * Selama pengembangan, API berjalan di laptop yang juga menjalankan Expo. Alamat laptop
 * berubah saat berganti Wi-Fi, jadi host di `.env` diganti dengan host Expo.
 * Alamat API yang sudah di-deploy tidak pernah diubah.
 */
export function resolveApiUrl(configuredUrl: string, expoHostUri: string | undefined): string {
  const url = configuredUrl.replace(/\/+$/, '');
  const expoHost = expoHostUri?.split(':')[0] ?? '';
  const configuredHost = /^http:\/\/([^:/]+)/.exec(url)?.[1];

  if (!configuredHost || !isLocalHost(configuredHost) || !PRIVATE_IPV4.test(expoHost)) return url;
  return url.replace(`http://${configuredHost}`, `http://${expoHost}`);
}
