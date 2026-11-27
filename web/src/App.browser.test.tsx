import { expect, it } from 'vitest';
import { render } from 'vitest-browser-preact';
import { App } from './App.tsx';

it('shows the app name and the build Version', async () => {
  const screen = await render(<App version="142-gabc1234" />);

  await expect.element(screen.getByRole('heading', { name: 'DYMO Label Designer' })).toBeVisible();
  await expect.element(screen.getByText('Version 142-gabc1234')).toBeVisible();
});
