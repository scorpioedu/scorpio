import { isPersonalMail } from '../src/lib/personal-mail';

test('personal providers and malformed addresses count as personal; school domains do not', () => {
  expect(isPersonalMail('sam@gmail.com')).toBe(true);
  expect(isPersonalMail('Sam@GMAIL.COM')).toBe(true);
  expect(isPersonalMail('no-domain')).toBe(true);
  expect(isPersonalMail('1677233@fcpsschools.net')).toBe(false);
  expect(isPersonalMail('teacher@fcps.edu')).toBe(false);
});
