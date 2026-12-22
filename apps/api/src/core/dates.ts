// Show dates are calendar days in India, whatever time zone the server runs in.
export const istDate = (now: Date = new Date()) =>
  new Date(now.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
