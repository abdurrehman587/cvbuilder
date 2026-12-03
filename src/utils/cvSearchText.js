const digitsOnly = (value) => String(value || '').replace(/\D/g, '');

export function cvPhone(cv) {
  const value = cv?.phone ?? cv?.cv_data?.personal_info?.phone ?? '';
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

export function cvEmail(cv) {
  const value = cv?.email ?? cv?.cv_data?.personal_info?.email ?? '';
  return typeof value === 'string' ? value.trim() : '';
}

export function phoneDigitVariants(value) {
  const digits = digitsOnly(value);
  const variants = new Set();
  const add = (variant) => {
    if (variant && variant.length >= 7) variants.add(variant);
  };

  add(digits);
  if (digits.startsWith('92')) {
    add(`0${digits.slice(2)}`);
    add(digits.slice(2));
  }
  if (digits.startsWith('0')) {
    add(`92${digits.slice(1)}`);
    add(digits.slice(1));
  }
  return [...variants];
}

export function phoneNumbersMatch(storedPhone, queryWord) {
  const queryVariants = phoneDigitVariants(queryWord);
  if (queryVariants.length === 0) return false;
  const storedVariants = phoneDigitVariants(storedPhone);
  if (storedVariants.length === 0) return false;
  return queryVariants.some((query) => (
    storedVariants.some((stored) => stored.includes(query) || query.includes(stored))
  ));
}

export function cvMatchesSearchWords(cv, words) {
  const name = String(cv?.name ?? '').toLowerCase();
  const title = String(cv?.title ?? '').toLowerCase();
  const company = String(cv?.company ?? '').toLowerCase();
  const phone = cvPhone(cv).toLowerCase();
  const email = cvEmail(cv).toLowerCase();
  const searchable = `${name} ${title} ${company} ${phone} ${email}`;

  return words.every((word) => searchable.includes(word) || phoneNumbersMatch(phone, word));
}

export function phoneSearchPatterns(word) {
  return phoneDigitVariants(word).map((variant) => `%${variant.split('').join('%')}%`);
}
