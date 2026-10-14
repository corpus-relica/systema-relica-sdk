/**
 * Error tests (#185 §1)
 *
 * A refused invoke's message is Archivist's `refusalMessage`
 * (method-runtime/invoke-refusal.ts): the headline, one
 * `lh / rel / rh: reason` line per refused fact (the first 10), then
 * "and N more".
 */

import { MethodInvokeError, parseFactRefusals } from '../errors';

const HEADLINE = "Submit's check refuses what this method would write. Nothing was written.";

describe('parseFactRefusals', () => {
  it('reads one refusal per fact line and skips the headline', () => {
    const message = [
      HEADLINE,
      'pump P-101 / is classified as / pump: pump P-101 is classified as pump already exists (fact 1234)',
      '42 / 1146 / 730044: would be left without a supertype or classification',
    ].join('\n');

    expect(parseFactRefusals(message)).toEqual({
      refusals: [
        {
          lh: 'pump P-101',
          rel: 'is classified as',
          rh: 'pump',
          reason: 'pump P-101 is classified as pump already exists (fact 1234)',
        },
        {
          lh: '42',
          rel: '1146',
          rh: '730044',
          reason: 'would be left without a supertype or classification',
        },
      ],
      more: 0,
    });
  });

  it('counts the refusals the message left out', () => {
    const message = [HEADLINE, 'a / b / c: bad', 'and 7 more'].join('\n');

    expect(parseFactRefusals(message).more).toBe(7);
  });

  it('answers no refusals when the check itself failed', () => {
    expect(parseFactRefusals(`${HEADLINE}\nArchivist did not answer`)).toEqual({
      refusals: [],
      more: 0,
    });
  });
});

describe('MethodInvokeError', () => {
  it('keeps the status and parses a 422 into refusals', () => {
    const error = new MethodInvokeError(`${HEADLINE}\na / b / c: bad\nand 2 more`, 'relateTo', 7, 422);

    expect(error.statusCode).toBe(422);
    expect(error.refusals).toEqual([{ lh: 'a', rel: 'b', rh: 'c', reason: 'bad' }]);
    expect(error.refusalsNotShown).toBe(2);
    expect(error).toBeInstanceOf(MethodInvokeError);
  });

  it('parses nothing for other statuses', () => {
    const error = new MethodInvokeError('a / b / c: not a refusal', 'relateTo', 7, 403);

    expect(error.statusCode).toBe(403);
    expect(error.refusals).toEqual([]);
  });
});
