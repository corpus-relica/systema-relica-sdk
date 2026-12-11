import { readFileSync } from 'fs';
import { join } from 'path';
import { compareUids, isTempUid, isUid, pathUid, requireUid } from '../uid';

const { cases } = JSON.parse(
  readFileSync(join(__dirname, 'fixtures', 'uid-edge-cases.json'), 'utf8')
) as { cases: { uid: string; isUid: boolean; temp: boolean }[] };

describe('UIDs are text (#36)', () => {
  it('isUid answers as @relica/types does on every edge case', () => {
    expect(cases.filter((c) => isUid(c.uid) !== c.isUid).map((c) => c.uid)).toEqual([]);
  });

  it('isTempUid answers as @relica/types does on every edge case', () => {
    expect(cases.filter((c) => isTempUid(c.uid) !== c.temp).map((c) => c.uid)).toEqual([]);
  });

  it('a number is never a UID', () => {
    for (const value of [730044, 0, 3.4, null, undefined]) expect(isUid(value)).toBe(false);
  });

  it('pathUid encodes a number UID', () => {
    expect(pathUid('#34E-1')).toBe('%2334E-1');
    expect(pathUid('730044')).toBe('730044');
  });

  it('compareUids puts digit UIDs first, by size, then numbers', () => {
    expect(['#5', '1000000000', '730000', '#34E-1', '99'].sort(compareUids)).toEqual([
      '99',
      '730000',
      '1000000000',
      '#5',
      '#34E-1',
    ]);
  });

  it('requireUid refuses a number, and text that is not a UID', () => {
    expect(requireUid('#340E-2', 'uid')).toBe('#340E-2');
    expect(() => requireUid(730044, 'uid')).toThrow('uid must be a UID as text, not a number: "730044"');
    expect(() => requireUid('#3.4', 'uid')).toThrow(/uid must be a UID/);
  });
});
