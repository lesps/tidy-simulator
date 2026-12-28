import { p, Scene, type SceneSpec } from '../gen/deal/Scene';
import type { SetPiece } from '../gen/AngledStop';
import type { Furnishing } from './furnishings';
import letterRack from './scenes/letter-rack.json';

const MAIL: SceneSpec[] = [
  // ---------------------------------------------------------------- in the rack
  { id: 'racksorted', thread: 'mail', on: ['rack'], when: 0, beats: [[p('love_letter', -18, 0), p('airmail_letter', 18, 0)], [], [p('harbor_postcard', 2, -4)], []] },
  { id: 'rackcards', thread: 'mail', on: ['rack'], when: 0, beats: [[p('harbor_postcard', -16, 0), p('stamp_sheet', 18, 0)], [], [p('love_letter', 0, 4)], []] },
  { id: 'rackpadded', thread: 'mail', on: ['rack'], when: 0, beats: [[p('airmail_letter', -10, 0)], [p('stamp_sheet', 24, 0)], [], [p('spoon', 0, 4)]] },
  { id: 'rackletters', thread: 'mail', on: ['rack'], when: 0, beats: [[p('love_letter', 8, 0)], [p('harbor_postcard', -22, 0)], [], [p('sugar_cookie', 26, 2)]] },
  { id: 'racktopparcel', thread: 'mail', on: ['racktop'], when: 0, beats: [[p('twine_parcel', -14, 0)], [p('love_letter', 24, -2)], [], [p('red_mug', 28, 4, { or: ['blue_mug', 'yellow_mug'] })]] },
  { id: 'racktoptube', thread: 'mail', on: ['racktop'], when: 0, beats: [[p('padded_mailer', 16, 0), p('stamp_sheet', -20, 0)], [], [p('harbor_postcard', -4, 6)], []] },
  // ---------------------------------------------------------------- read and answered
  { id: 'openedpost', thread: 'mail', on: ['table'], beats: [
    [p('love_letter', 0, 0), p('teacup', 40, -6, { or: ['blue_mug', 'red_mug'] })],
    [p('airmail_letter', -34, 14, { rot: 16 })],
    [p('knife', 10, 26, { rot: 40 }), p('oatmeal_cookie', 46, 20)],
    [p('harbor_postcard', -46, -18, { rot: 340 }), p('love_letter', 24, 34, { fell: true, rot: 30 })],
  ] },
  { id: 'writingback', thread: 'mail', on: ['table', 'worktop'], beats: [
    [p('stamp_sheet', 0, 0), p('airmail_letter', 38, 4)],
    [p('harbor_postcard', -38, 0)],
    [p('glass', 22, -28), p('love_letter', 8, 26, { rot: 350 })],
    [p('stamp_sheet', -56, 22, { rot: 24 }), p('croissant', 66, -14)],
  ] },
  { id: 'unpacking', thread: 'mail', on: ['worktop', 'table'], beats: [
    [p('twine_parcel', 0, 0)],
    [p('padded_mailer', 42, 4)],
    [p('cutter_heart', -34, 10), p('spoon', 20, 24, { fell: true, rot: 30 })],
    [p('honey_jar', -40, -14), p('stamp_sheet', 66, 16)],
  ] },
  { id: 'tubeonfloor', thread: 'mail', on: ['floor'], by: ['table', 'rug', 'chair'], beats: [
    [p('mailing_tube', 0, 0, { rot: 60 }), p('harbor_postcard', 44, -8)],
    [p('love_letter', -40, 6, { rot: 20 })],
    [p('stamp_sheet', 20, -32), p('chocolate_cupcake', -20, 32)],
    [p('padded_mailer', 72, 14), p('airmail_letter', -62, -20, { rot: 340 })],
  ] },
  // ---------------------------------------------------------------- just come through the door
  { id: 'doormat', thread: 'mail', on: ['floor'], by: ['door', 'rack'], beats: [
    [p('airmail_letter', 0, 0, { rot: 14 }), p('love_letter', 34, 12, { rot: 340 })],
    [p('harbor_postcard', -32, -10)],
    [p('padded_mailer', 12, -34), p('orange', -30, 26)],
    [p('stamp_sheet', 62, -14, { rot: 30 }), p('love_letter', -62, 14)],
  ] },
  { id: 'parcelsin', thread: 'mail', on: ['floor'], by: ['door', 'rack', 'rug'], beats: [
    [p('twine_parcel', 0, 0), p('padded_mailer', 42, 8)],
    [p('mailing_tube', -38, -8, { rot: 20 })],
    [p('twine_parcel', 20, -36), p('dish_towel', -34, 28, { rot: 12 })],
    [p('love_letter', 76, -8), p('jar', -70, 6)],
  ] },
  { id: 'postbox', thread: 'mail', on: ['floor'], prop: 'box', by: ['door', 'rack', 'table'], beats: [
    [p('twine_parcel', -12, 2, { packed: true }), p('mailing_tube', 16, 4, { packed: true })],
    [p('love_letter', 52, -22, { rot: 20 })],
    [p('padded_mailer', -52, -22), p('pear', 24, -44)],
    [p('harbor_postcard', 78, 2, { rot: 335 }), p('stamp_sheet', -20, -50)],
  ] },
  { id: 'posttote', thread: 'mail', on: ['floor'], prop: 'tote', by: ['door', 'rack', 'counter'], beats: [
    [p('padded_mailer', -8, 2, { packed: true }), p('bread_baguette', 12, 4, { packed: true })],
    [p('airmail_letter', 44, -18, { rot: 12 })],
    [p('banana', -40, -18), p('twine_parcel', 10, -42)],
    [p('love_letter', 66, 6, { rot: 330 }), p('stamp_sheet', -58, 8)],
  ] },
  { id: 'letterchair', thread: 'mail', on: ['seat'], beats: [[p('airmail_letter', 0, 0)], [], [p('love_letter', 12, 18, { fell: true })], [p('stamp_sheet', -20, 26, { fell: true })]] },
  { id: 'parcelchair', thread: 'mail', on: ['seat'], beats: [[p('twine_parcel', 0, 0)], [], [p('harbor_postcard', -14, 20, { fell: true })], []] },
];

/** A little stand for the mail, out on the floor by the way in. */
export const LETTER_RACK: Furnishing = {
  id: 'letters',
  piece: 'letterrack',
  set: letterRack as unknown as SetPiece,
  at: { a: [600, 50], b: [520, 230], c: [606, 20] },
  scenes: MAIL.map((s) => new Scene(s)),
  least: [1, 3],
  things: {
    love_letter: { px: 45, pose: 'flat' },
    airmail_letter: { px: 47, pose: 'flat' },
    harbor_postcard: { px: 45, pose: 'flat' },
    stamp_sheet: { px: 38, pose: 'flat' },
    padded_mailer: { px: 48, pose: 'flat' },
    twine_parcel: { px: 46, pose: 'stand' },
    mailing_tube: { px: 60, pose: 'long' },
  },
  owned: { love_letter: 4, airmail_letter: 3, harbor_postcard: 3, stamp_sheet: 2, padded_mailer: 2, twine_parcel: 2, mailing_tube: 1 },
  // Nothing else in the house would fit its basket, so nothing sits out.
  clashes: [],
};
