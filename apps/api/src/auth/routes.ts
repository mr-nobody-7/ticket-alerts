// /api/auth: sign-up, login, refresh, logout and "who am I".
import { Credentials, LoginBody } from "@ta/shared";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { Deps } from "../app.js";
import { HttpError } from "../errors.js";
import { endSession, publicUser, requireUser, sha256, startSession } from "./session.js";

export const BCRYPT_COST = 12;
// Compared against when the email is unknown, so both failures take the same time.
const DUMMY_HASH = bcrypt.hashSync("no such user", BCRYPT_COST);

export function authRoutes({ db, config }: Deps) {
  const router = Router();
  const limited = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    message: { error: "Too many attempts. Try again in a few minutes." },
  });
  const signupOpen = async () => config.ALLOW_SIGNUP || (await db.user.count()) === 0;

  router.get("/config", async (_req, res) => {
    res.json({ signupOpen: await signupOpen() });
  });

  router.post("/signup", limited, async (req, res) => {
    const { email, password } = Credentials.parse(req.body);
    if (!(await signupOpen())) throw new HttpError(403, "Sign-up is closed");
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    // skipDuplicates makes "already exists" safe even when two requests race.
    const [user] = await db.user.createManyAndReturn({
      data: [{ email, passwordHash }],
      skipDuplicates: true,
    });
    if (!user) throw new HttpError(409, "An account with this email already exists");
    await startSession(res, db, config, user.id);
    res.status(201).json({ user: publicUser(user) });
  });

  router.post("/login", limited, async (req, res) => {
    const { email, password } = LoginBody.parse(req.body);
    const user = await db.user.findUnique({ where: { email } });
    const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, "Wrong email or password");
    await startSession(res, db, config, user.id);
    res.json({ user: publicUser(user) });
  });

  router.post("/refresh", async (req, res) => {
    const tokenHash = sha256(req.cookies?.ta_rt ?? "");
    const token = await db.refreshToken.findUnique({ where: { tokenHash } });
    if (!token || token.expiresAt < new Date()) {
      endSession(res, config);
      throw new HttpError(401, "Please log in");
    }
    // Claim the token in one statement, so it can only ever be exchanged once.
    const claimed = await db.refreshToken.updateMany({
      where: { id: token.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claimed.count === 0) {
      // A used token came back: someone else may hold a copy, so end every session.
      await db.refreshToken.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      endSession(res, config);
      throw new HttpError(401, "Please log in again");
    }
    await startSession(res, db, config, token.userId);
    res.json({ ok: true });
  });

  router.post("/logout", async (req, res) => {
    await db.refreshToken.updateMany({
      where: { tokenHash: sha256(req.cookies?.ta_rt ?? ""), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    endSession(res, config);
    res.json({ ok: true });
  });

  router.get("/me", requireUser(config), async (_req, res) => {
    const user = await db.user.findUnique({ where: { id: res.locals.userId } });
    if (!user) throw new HttpError(401, "Please log in");
    res.json({ user: publicUser(user) });
  });

  return router;
}
