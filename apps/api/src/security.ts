// Guards that apply to every response or to expensive requests.
import type { RequestHandler } from "express";
import { rateLimit } from "express-rate-limit";

// The static export starts itself with inline scripts, so those have to stay allowed.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export const securityHeaders =
  (production: boolean): RequestHandler =>
  (req, res, next) => {
    res.set({
      "Content-Security-Policy": CSP,
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      // A reset link carries its token in the address, which must not travel to other sites.
      "Referrer-Policy": "no-referrer",
    });
    if (production) res.set("Strict-Transport-Security", "max-age=31536000");
    if (req.path.startsWith("/api/")) res.set("Cache-Control", "no-store");
    next();
  };

/**
 * Refuses changes asked for by another website (CSRF). Browsers say where a request came from;
 * SameSite cookies already block this, and this also covers sibling subdomains.
 */
export const sameOriginOnly: RequestHandler = (req, res, next) => {
  const site = req.get("sec-fetch-site");
  if (["GET", "HEAD", "OPTIONS"].includes(req.method) || !site) return next();
  if (site === "same-origin" || site === "none") return next();
  res.status(403).json({ error: "Requests from other websites are not allowed" });
};

/** A limit per signed-in user. Put it after `requireUser`. */
export const perUser = (limit: number, minutes: number) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    keyGenerator: (_req, res) => res.locals.userId as string,
    message: { error: "Too many requests. Wait a few minutes and try again." },
  });
