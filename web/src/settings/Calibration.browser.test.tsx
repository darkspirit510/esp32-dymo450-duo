import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { harness, receivedJobs, renderApp } from '../testing/appHarness.tsx';

type Screen = Awaited<ReturnType<typeof renderApp>>;

beforeAll(async () => {
  await loadBundledFonts();
});

beforeEach(() => {
  harness.reset();
});

async function putOnTheFake(media: string, across: number, along: number): Promise<void> {
  const reply = await harness.fake.handle(
    new Request(`http://fake/api/calibration/${media}`, { method: 'PUT', body: JSON.stringify({ across, along }) }),
  );
  expect(reply.status).toBe(200);
}

async function storedOnTheFake(): Promise<Record<string, { across: number; along: number }>> {
  return (await (await harness.fake.handle(new Request('http://fake/api/calibration'))).json()) as Record<string, { across: number; along: number }>;
}

async function openCalibration(screen: Screen) {
  await screen.getByRole('button', { name: 'Settings' }).click();
  const section = screen.getByRole('region', { name: 'Printer calibration' });
  await expect.element(section.getByRole('button', { name: /^12 mm tape/ })).toBeVisible();
  return section;
}

describe('Settings: Printer calibration', () => {
  it('lists every Media with its offsets in mm', async () => {
    // 3 dots at 180 dpi is 0.42 mm; −12 and 7 dots at 300 dpi are −1.02 and 0.59 mm.
    await putOnTheFake('tape-12', 3, 0);
    await putOnTheFake('paper-51x89', -12, 7);
    const screen = await renderApp();

    const section = await openCalibration(screen);

    await expect.element(section.getByRole('button', { name: '12 mm tape Across +0.4 mm' })).toBeVisible();
    await expect.element(section.getByRole('button', { name: '6 mm tape Across 0.0 mm' })).toBeVisible();
    await expect.element(section.getByRole('button', { name: 'Appointment card · 51 × 89 mm Across −1.0 mm Along +0.6 mm' })).toBeVisible();
    await expect.element(section.getByRole('button', { name: /^Address · 28 × 89 mm Across 0.0 mm Along 0.0 mm$/ })).toBeVisible();
  });

  it('adds an applied correction to the stored offset', async () => {
    await putOnTheFake('tape-12', 3, 0);
    const screen = await renderApp();
    const section = await openCalibration(screen);

    await section.getByRole('button', { name: /^12 mm tape/ }).click();
    await expect.element(section.getByRole('spinbutton', { name: 'Correction along (mm)' })).not.toBeInTheDocument();
    await section.getByRole('spinbutton', { name: 'Correction across (mm)' }).fill('0.5');
    await section.getByRole('button', { name: 'Apply' }).click();

    // 0.5 mm is 3.5 dots at 180 dpi, rounded to 4: 3 + 4 = 7 dots, 0.99 mm.
    await expect.element(section.getByRole('button', { name: '12 mm tape Across +1.0 mm' })).toBeVisible();
    expect(await storedOnTheFake()).toEqual({ 'tape-12': { across: 7, along: 0 } });
    await expect.element(section.getByRole('spinbutton', { name: 'Correction across (mm)' })).toHaveValue(null);
  });

  it('corrects paper along the feed too', async () => {
    const screen = await renderApp();
    const section = await openCalibration(screen);

    await section.getByRole('button', { name: /^Appointment card/ }).click();
    await section.getByRole('spinbutton', { name: 'Correction across (mm)' }).fill('-0.3');
    await section.getByRole('spinbutton', { name: 'Correction along (mm)' }).fill('1.2');
    await section.getByRole('button', { name: 'Apply' }).click();

    // −0.3 mm is −3.54 dots at 300 dpi, rounded to −4; 1.2 mm is 14.17, rounded to 14.
    await expect.poll(storedOnTheFake).toEqual({ 'paper-51x89': { across: -4, along: 14 } });
  });

  it('says why an offset beyond 3.0 mm is refused, and keeps the stored one', async () => {
    await putOnTheFake('tape-12', 20, 0);
    const screen = await renderApp();
    const section = await openCalibration(screen);

    await section.getByRole('button', { name: /^12 mm tape/ }).click();
    await section.getByRole('spinbutton', { name: 'Correction across (mm)' }).fill('0.5');
    await section.getByRole('button', { name: 'Apply' }).click();

    await expect.element(section.getByRole('alert')).toHaveTextContent('Offset out of range');
    expect(await storedOnTheFake()).toEqual({ 'tape-12': { across: 20, along: 0 } });
  });

  it('resets a Media to 0', async () => {
    await putOnTheFake('tape-12', 3, 0);
    const screen = await renderApp();
    const section = await openCalibration(screen);

    await section.getByRole('button', { name: /^12 mm tape/ }).click();
    await section.getByRole('button', { name: 'Reset to 0' }).click();

    await expect.element(section.getByRole('button', { name: '12 mm tape Across 0.0 mm' })).toBeVisible();
    expect(await storedOnTheFake()).toEqual({});
  });

  it('prints the Test pattern as an ordinary one-copy job for the selected Media', async () => {
    const screen = await renderApp();
    const section = await openCalibration(screen);

    await section.getByRole('button', { name: /^24 mm tape/ }).click();
    await section.getByRole('button', { name: 'Print test pattern' }).click();

    await expect.element(section.getByText('Test pattern sent.')).toBeVisible();
    const jobs = await receivedJobs();
    expect(jobs).toHaveLength(1);
    // 6 cm at 180 dpi, by the 128-dot band of 24 mm tape.
    expect(jobs[0]?.query).toMatchObject({ printer: 'tape', media: 'tape-24', copies: '1', rows: '425', bytesPerRow: '16' });
  });

  it('is disabled while a job runs', async () => {
    harness.fake.setScenario('busy');
    const screen = await renderApp();
    const section = await openCalibration(screen);

    await expect.element(section.getByText('Wait until printing finishes')).toBeVisible();
    await expect.element(section.getByRole('button', { name: /^12 mm tape/ })).toBeDisabled();
  });
});
