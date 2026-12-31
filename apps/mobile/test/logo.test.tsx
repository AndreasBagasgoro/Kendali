import { render } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';
import { WakingScreen } from '../src/components/waking-notice';
import { openApp, resetApp } from './open-app';

const logo = () => screen.findByRole('image', { name: 'Kendali' });
beforeEach(resetApp);

test('layar sambutan menampilkan logo', async () => {
  await openApp({});
  expect(await logo()).toBeOnTheScreen();
});

test('Pengaturan menampilkan logo', async () => {
  await openApp({}, { session: true, url: '/settings' });
  expect(await logo()).toBeOnTheScreen();
});

test('layar tunggu server menampilkan logo', async () => {
  const view = await render(<WakingScreen />);
  expect(view.getByRole('image', { name: 'Kendali' })).toBeOnTheScreen();
});
