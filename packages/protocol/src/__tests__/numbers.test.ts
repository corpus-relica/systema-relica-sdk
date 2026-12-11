import { NUMBER_KINDS, numberKindOf, numberTextFor, numberUidOf } from '../numbers';

describe("a number's UID is its written value (#36, MDR-003)", () => {
  it.each([
    ['3.4', '#34E-1', '928233'],
    ['3.40', '#340E-2', '928234'],
    ['0.5', '#5E-1', '928233'],
    ['-10.1', '#-101E-1', '928233'],
    ['0', '#0', '920005'],
    ['-7', '#-7', '920005'],
    ['42', '#42', '920245'],
    ['1000000', '#1000000', '920245'],
    ['0.00001', '#1E-5', '920008'],
  ])('%s is %s, a value of %s', (text, uid, kind) => {
    expect(numberUidOf(text)).toBe(uid);
    expect(numberKindOf(text)).toBe(kind);
  });

  it.each(['+3', '.5', '5.', '007', '1,000', '1e6', '-0', ' 3', '3.4 m', ''])('refuses %j', (text) => {
    expect(numberUidOf(text)).toBeNull();
    expect(numberKindOf(text)).toBeNull();
  });

  it('names its kinds as @relica/types does', () => {
    expect(NUMBER_KINDS.decimals[4]).toBe('928236');
  });
});

describe('numberTextFor', () => {
  it('writes a JS number with the decimals its kind fixes', () => {
    expect(numberTextFor(10, NUMBER_KINDS.decimals[2])).toBe('10.00');
    expect(numberTextFor(3.4, NUMBER_KINDS.decimals[1])).toBe('3.4');
    expect(numberTextFor(42, NUMBER_KINDS.natural)).toBe('42');
    expect(numberTextFor(-7, NUMBER_KINDS.integer)).toBe('-7');
  });

  it('answers null rather than lose digits or pick a kind that does not fit', () => {
    expect(numberTextFor(10.567, NUMBER_KINDS.decimals[2])).toBeNull();
    expect(numberTextFor(3.5, NUMBER_KINDS.natural)).toBeNull();
    expect(numberTextFor(-7, NUMBER_KINDS.natural)).toBeNull();
    expect(numberTextFor(1.5, NUMBER_KINDS.rational)).toBeNull();
    expect(numberTextFor(1, '730000')).toBeNull();
  });
});
