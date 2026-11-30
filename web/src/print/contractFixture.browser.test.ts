import { beforeAll, expect, it } from 'vitest';
import { GoldenFile } from '../../tests/GoldenFile.ts';
import { NEW_DESIGN } from '../design/newDesign.ts';
import { loadBundledFonts } from '../fonts/loadBundledFonts.ts';
import { mediaById, TAPE_TYPES } from '../media/catalogue.ts';
import { rasterize } from '../raster/rasterize.ts';
import { render } from '../render/render.ts';
import { printQuery } from './printQuery.ts';

/*
 * The contract fixture: what the browser sends to `POST /api/print` for one known Design.
 * The firmware host tests feed these files through the request parser and the encoder, so both
 * sides agree on the body layout. Rewritten only by the manual `goldens` workflow.
 */
const FIXTURES = 'firmware/components/http/host_test/fixtures';

beforeAll(async () => {
  await loadBundledFonts();
});

it('writes the packed rows and query string of "Test" on 12 mm tape, 2 copies', async () => {
  const tape12 = mediaById('tape-12');
  const raster = rasterize(render({ ...NEW_DESIGN, text: 'Test' }, tape12).image);
  const body = raster.packRows();
  const query = printQuery({ media: tape12, raster, copies: 2, tapeType: TAPE_TYPES[0] });

  expect(query).toBe('printer=tape&bytesPerRow=8&rows=283&copies=2&media=tape-12&tapeType=0');
  expect(body.length).toBe(8 * 283);
  await new GoldenFile(`${FIXTURES}/contract-tape-12.query`).expectBytes(new TextEncoder().encode(query));
  await new GoldenFile(`${FIXTURES}/contract-tape-12.bin`).expectBytes(body);
});

/*
 * The approval golden Designs: printed once on the real 450 Duo, checked by eye, and their `last.bin` committed
 * as `approved-<media>.bin`. These write the rows and query the browser sends for them; the firmware test feeds
 * both through the parser and the encoder and must reproduce the approved bytes exactly.
 */
it.each([
  ['tape-12', 'Test Test Test'],
  ['paper-51x89', 'Test Test Test\nExample 123'],
])('writes the rows and query string of the golden %s Design, 1 copy', async (mediaId, text) => {
  const media = mediaById(mediaId);
  const raster = rasterize(render({ ...NEW_DESIGN, text }, media).image);
  const query = printQuery({ media, raster, copies: 1, tapeType: TAPE_TYPES[0] });

  await new GoldenFile(`${FIXTURES}/golden-${mediaId}.query`).expectBytes(new TextEncoder().encode(query));
  await new GoldenFile(`${FIXTURES}/golden-${mediaId}.bin`).expectBytes(raster.packRows());
});
