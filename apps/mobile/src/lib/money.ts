// Uang dari API berupa teks desimal, misalnya "150000.50". Di sini dihitung dalam sen dengan
// BigInt, karena angka biasa membulatkan nominal besar.

function toCents(value: string): bigint {
  const [whole, decimals = ''] = value.replace('-', '').split('.');
  const cents = BigInt(whole + decimals.padEnd(2, '0'));
  return value.startsWith('-') ? -cents : cents;
}

function fromCents(cents: bigint): string {
  const isNegative = cents < BigInt(0);
  const digits = String(isNegative ? -cents : cents).padStart(3, '0');
  return `${isNegative ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

export const addMoney = (values: string[]): string =>
  fromCents(values.reduce((total, value) => total + toCents(value), BigInt(0)));

export const subtractMoney = (value: string, other: string): string =>
  fromCents(toCents(value) - toCents(other));

export const isZero = (value: string): boolean => toCents(value) === BigInt(0);

/** Sama nilainya, walau ditulis berbeda: "50000" dan "50000.00". */
export const isSameMoney = (one: string, other: string): boolean => toCents(one) === toCents(other);

const groupThousands = (digits: string) => digits.replace(/\B(?=(\d{3})+$)/g, '.');

/** "150000.00" menjadi "Rp150.000". Sen hanya ditulis bila ada. */
export function formatMoney(value: string): string {
  const [whole, decimals] = fromCents(toCents(value)).split('.');
  const sign = whole.startsWith('-') ? '−' : '';
  return `${sign}Rp${groupThousands(whole.replace('-', ''))}${decimals === '00' ? '' : `,${decimals}`}`;
}

/** Merapikan nominal selama diketik: titik untuk ribuan, koma untuk sen. */
export function formatMoneyInput(text: string): string {
  const [whole, ...rest] = text.replace(/[^\d,]/g, '').split(',');
  const hasComma = rest.length > 0;
  const digits = whole.replace(/^0+(?=\d)/, '') || (hasComma ? '0' : '');
  const sign = /^[-−]/.test(text) ? '-' : '';
  return `${sign}${groupThousands(digits)}${hasComma ? `,${rest.join('').slice(0, 2)}` : ''}`;
}

/** Isian pengguna menjadi teks untuk API: "150.000,50" menjadi "150000.50". */
export const parseMoneyInput = (text: string): string =>
  formatMoneyInput(text).replace(/\./g, '').replace(',', '.').replace(/\.$/, '');
