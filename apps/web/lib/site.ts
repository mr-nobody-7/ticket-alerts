// The web app is also published at GitHub Pages, under a sub-path and without a server behind it.
// That copy is the public demo: lib/demo answers in place of the API, and accounts, phone settings
// and the service worker are left out.
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const HAS_SERVER = BASE_PATH === "";
export const REPO = "https://github.com/mr-nobody-7/ticket-alerts";
