// Production is a static export that Express serves. `next dev` instead proxies /api to the API,
// so the browser sees one origin in both and cookies behave the same.
// NEXT_PUBLIC_BASE_PATH is set only for the public demo on GitHub Pages (see lib/site.ts).
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

// Next would otherwise write its own notes file into the project.
const quiet = { agentRules: false, experimental: { agentUpgrade: false } };

export default (phase) =>
  phase === PHASE_DEVELOPMENT_SERVER
    ? {
        ...quiet,
        rewrites: async () => [
          { source: "/api/:path*", destination: "http://localhost:3100/api/:path*" },
        ],
      }
    : {
        ...quiet,
        output: "export",
        images: { unoptimized: true },
        basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
        // GitHub Pages finds /watches/ as watches/index.html; Express maps /watches to watches.html.
        trailingSlash: Boolean(process.env.NEXT_PUBLIC_BASE_PATH),
      };
