import { highlight, matcher } from './highlight';

describe('highlight', () => {
  it('returns the text untouched when there is no search', () => {
    expect(highlight('Hello world', '  ')).toEqual([{ text: 'Hello world', match: false }]);
  });

  it('marks every match, ignoring case, and keeps the original spelling', () => {
    expect(highlight('Reset my PASSWORD, password help', 'password')).toEqual([
      { text: 'Reset my ', match: false },
      { text: 'PASSWORD', match: true },
      { text: ', ', match: false },
      { text: 'password', match: true },
      { text: ' help', match: false },
    ]);
  });

  it('treats special characters as plain text', () => {
    expect(highlight('Price is $5 (approx.)', '(approx.)')).toEqual([
      { text: 'Price is $5 ', match: false },
      { text: '(approx.)', match: true },
    ]);
    expect(() => highlight('anything', '[')).not.toThrow();
  });
});

describe('matcher', () => {
  it('matches everything for an empty search, and only matching text otherwise', () => {
    expect(matcher('')('anything')).toBe(true);
    expect(matcher('bill')('My Billing question')).toBe(true);
    expect(matcher('bill')('Account')).toBe(false);
  });
});
