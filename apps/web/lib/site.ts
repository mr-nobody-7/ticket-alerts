// The landing page is also published on its own at GitHub Pages, under a sub-path and without a
// server behind it. There, links into the app and the service worker are left out.
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
export const HAS_SERVER = BASE_PATH === "";
