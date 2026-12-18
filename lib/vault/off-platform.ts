/**
 * Sites used to contact, pay or book someone outside WorkGraph. Sellers cannot
 * link to them. Video and document hosts are deliberately not listed.
 */
const OFF_PLATFORM_HOSTS = [
  // Messaging and social profiles
  "wa.me",
  "whatsapp.com",
  "t.me",
  "telegram.me",
  "telegram.org",
  "discord.gg",
  "discord.com",
  "signal.me",
  "m.me",
  "facebook.com",
  "instagram.com",
  "linkedin.com",
  "twitter.com",
  "x.com",
  // Booking, selling and payment
  "calendly.com",
  "cal.com",
  "topmate.io",
  "preplaced.in",
  "gumroad.com",
  "paypal.com",
  "paypal.me",
  "razorpay.me",
  "rzp.io",
  "buymeacoffee.com",
  "ko-fi.com",
  // Link pages and shorteners, which hide where they lead
  "linktr.ee",
  "bit.ly",
  "tinyurl.com",
];

export function isOffPlatformLink(address: string): boolean {
  let host: string;
  try {
    host = new URL(address).hostname.toLowerCase().replace(/\.+$/, "");
  } catch {
    return false;
  }
  return OFF_PLATFORM_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
}
