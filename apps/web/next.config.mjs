// Production is a static export that Express serves. `next dev` instead proxies /api to the API,
// so the browser sees one origin in both and cookies behave the same.
import { PHASE_DEVELOPMENT_SERVER } from "next/constants.js";

export default (phase) =>
  phase === PHASE_DEVELOPMENT_SERVER
    ? {
        rewrites: async () => [
          { source: "/api/:path*", destination: "http://localhost:3100/api/:path*" },
        ],
      }
    : { output: "export", images: { unoptimized: true } };
