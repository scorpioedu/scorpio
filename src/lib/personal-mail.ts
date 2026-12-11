// Personal mail providers. Addresses here always get a sign-up code, which catches typos in a
// student's own address. Any other domain (a school's, say) may block outside mail, so a student
// signing up from one can join with a class code instead. Shared by the server and the code screen.
const PERSONAL_MAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "gmx.com",
  "mail.com",
  "zoho.com",
  "yandex.com",
]);

/** True for a personal provider such as Gmail. An address with no domain counts as personal. */
export function isPersonalMail(email: string) {
  const domain = email.includes("@") ? email.split("@").pop()!.trim().toLowerCase() : "";
  return !domain || PERSONAL_MAIL.has(domain);
}
