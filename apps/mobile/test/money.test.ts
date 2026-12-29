import { addMoney, formatMoney, formatMoneyInput, parseMoneyInput, subtractMoney } from '../src/lib/money';

test.each([
  ['150000.00', 'Rp150.000'],
  ['0', 'Rp0'],
  ['-0.00', 'Rp0'],
  ['999', 'Rp999'],
  ['-1250000.00', '−Rp1.250.000'],
  ['150000.50', 'Rp150.000,50'],
  ['150000.5', 'Rp150.000,50'],
  // Nominal terbesar yang diterima API; angka biasa di JavaScript akan membulatkannya.
  ['9999999999999.99', 'Rp9.999.999.999.999,99'],
])('menampilkan %s sebagai %s', (value, shown) => {
  expect(formatMoney(value)).toBe(shown);
});

test.each([
  ['150.000', '150000'],
  ['Rp150.000,50', '150000.50'],
  ['-1.250.000', '-1250000'],
  ['−50.000', '-50000'],
  ['12,', '12'],
  [',5', '0.5'],
  ['007', '7'],
  ['', ''],
])('membaca isian %j sebagai %j', (typed, value) => {
  expect(parseMoneyInput(typed)).toBe(value);
});

test('titik ribuan mengikuti saat angka diketik dan dihapus', () => {
  expect(formatMoneyInput('1500')).toBe('1.500');
  expect(formatMoneyInput('1.5000')).toBe('15.000');
  expect(formatMoneyInput('1.50')).toBe('150');
  expect(formatMoneyInput('1.500,')).toBe('1.500,');
  expect(formatMoneyInput('1.500,257')).toBe('1.500,25');
  expect(formatMoneyInput('-')).toBe('-');
});

test('menjumlahkan dan mengurangkan tanpa pembulatan', () => {
  expect(addMoney([])).toBe('0.00');
  expect(addMoney(['9999999999999.99', '9999999999999.99'])).toBe('19999999999999.98');
  expect(addMoney(['0.10', '0.20', '-1.00'])).toBe('-0.70');
  expect(subtractMoney('11700000', '11750000.00')).toBe('-50000.00');
  expect(subtractMoney('0.05', '0')).toBe('0.05');
});
