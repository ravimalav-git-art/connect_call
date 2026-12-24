import {
  formatDuration,
  formatPhoneForDisplay,
  getInitials,
  isValidE164Phone,
  normalizePhoneNumber,
} from '../src/utils/phone';

describe('phone utilities', () => {
  test('normalizes local numbers with default country code', () => {
    expect(normalizePhoneNumber('9876543210', '+91')).toBe('+919876543210');
    expect(normalizePhoneNumber('098765 43210', '+91')).toBe('+919876543210');
    expect(normalizePhoneNumber('+1 (415) 555-0199', '+91')).toBe('+14155550199');
  });

  test('validates E.164 phone numbers', () => {
    expect(isValidE164Phone('+919876543210')).toBe(true);
    expect(isValidE164Phone('+14155550199')).toBe(true);
    expect(isValidE164Phone('9876543210')).toBe(false);
    expect(isValidE164Phone('+0123456')).toBe(false);
  });

  test('formats durations cleanly', () => {
    expect(formatDuration(0)).toBe('00:00');
    expect(formatDuration(65)).toBe('01:05');
    expect(formatDuration(3661)).toBe('01:01:01');
  });

  test('computes initials and formatted phone display', () => {
    expect(getInitials('Aarav Sharma')).toBe('AS');
    expect(getInitials('Meera')).toBe('ME');
    expect(formatPhoneForDisplay('+919876543210')).toBe('+91 98765 43210');
  });
});
