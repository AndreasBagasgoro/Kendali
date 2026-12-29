const PRIVATE_IPV4 = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)[\d.]+$/;

const isLocalHost = (host: string) =>
  host === 'localhost' || host.startsWith('127.') || PRIVATE_IPV4.test(host);

/**
 * Selama pengembangan, API berjalan di laptop yang juga menjalankan Expo. Alamat laptop
 * berubah saat berganti Wi-Fi, jadi host di `.env` diganti dengan host Expo.
 * Alamat API yang sudah di-deploy tidak pernah diubah.
 *
 * Di browser, `localhost` juga berarti laptop itu sendiri; di ponsel dan emulator tidak.
 */
export function resolveApiUrl(
  configuredUrl: string,
  expoHostUri: string | undefined,
  { isBrowser = false } = {},
): string {
  const url = configuredUrl.replace(/\/+$/, '');
  const expoHost = expoHostUri?.split(':')[0] ?? '';
  const configuredHost = /^http:\/\/([^:/]+)/.exec(url)?.[1];

  const isLaptop = isBrowser ? isLocalHost(expoHost) : PRIVATE_IPV4.test(expoHost);

  if (!configuredHost || !isLocalHost(configuredHost) || !isLaptop) return url;
  return url.replace(`http://${configuredHost}`, `http://${expoHost}`);
}
