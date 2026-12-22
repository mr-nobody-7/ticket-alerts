// Sessions: a short access token (stateless check) plus a long refresh token stored only as a hash,
// so a database leak gives no usable sessions and any session can be revoked.
import { createHash, randomBytes } from "node:crypto";
import type { PrismaClient, User } from "@prisma/client";
import type { CookieOptions, RequestHandler, Response } from "express";
import jwt from "jsonwebtoken";
import type { Config } from "../config.js";
import { HttpError } from "../errors.js";

const ACCESS_SECONDS = 15 * 60;
const REFRESH_SECONDS = 30 * 24 * 60 * 60;

export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
export const randomToken = () => randomBytes(32).toString("base64url");
export const publicUser = ({ id, email, name }: User) => ({ id, email, name });

const cookie = (config: Config, path: string): CookieOptions => ({
  httpOnly: true,
  sameSite: "lax",
  secure: config.NODE_ENV === "production",
  path,
});

export async function startSession(
  res: Response,
  db: PrismaClient,
  config: Config,
  userId: string,
) {
  const refresh = randomToken();
  await db.refreshToken.create({
    data: {
      userId,
      tokenHash: sha256(refresh),
      expiresAt: new Date(Date.now() + REFRESH_SECONDS * 1000),
    },
  });
  const access = jwt.sign({ sub: userId }, config.JWT_SECRET, { expiresIn: ACCESS_SECONDS });
  res.cookie("ta_at", access, { ...cookie(config, "/"), maxAge: ACCESS_SECONDS * 1000 });
  res.cookie("ta_rt", refresh, { ...cookie(config, "/api/auth"), maxAge: REFRESH_SECONDS * 1000 });
}

export function endSession(res: Response, config: Config) {
  res.clearCookie("ta_at", cookie(config, "/"));
  res.clearCookie("ta_rt", cookie(config, "/api/auth"));
}

/** Puts the logged-in user's id in res.locals.userId, or answers 401. */
export const requireUser =
  (config: Config): RequestHandler =>
  (req, res, next) => {
    try {
      const payload = jwt.verify(req.cookies?.ta_at ?? "", config.JWT_SECRET, {
        algorithms: ["HS256"],
      });
      res.locals.userId = (payload as jwt.JwtPayload).sub;
    } catch {
      throw new HttpError(401, "Please log in");
    }
    next();
  };
