// /api/auth: sign-up, login, refresh, logout and "who am I".
import {
  ChangePasswordBody,
  Credentials,
  DeleteAccountBody,
  ForgotBody,
  LoginBody,
  ResetBody,
} from "@ta/shared";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { Deps } from "../app.js";
import { HttpError } from "../errors.js";
import { resetMailer } from "./mail.js";
import {
  endSession,
  publicUser,
  randomToken,
  requireUser,
  sha256,
  startSession,
} from "./session.js";

export const BCRYPT_COST = 12;
// Compared against when the email is unknown, so both failures take the same time.
const DUMMY_HASH = bcrypt.hashSync("no such user", BCRYPT_COST);

const RESET_MINUTES = 30;

export function authRoutes({ db, config, sendResetMail = resetMailer(config) }: Deps) {
  const router = Router();
  const limited = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    message: { error: "Too many attempts. Try again in a few minutes." },
  });
  // Two sign-ups at the same moment can go one over the limit, which does no harm.
  const signupOpen = async () => {
    const users = await db.user.count();
    return users === 0 || (config.ALLOW_SIGNUP && users < config.MAX_USERS);
  };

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
    if (!user || !ok) {
      // For spotting password guessing. The address only: never the email or password typed.
      console.warn(`Failed login from ${req.ip}`);
      throw new HttpError(401, "Wrong email or password");
    }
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
      console.warn(`Refresh token reused from ${req.ip}: all sessions ended`);
      await db.refreshToken.deleteMany({ where: { userId: token.userId } });
      endSession(res, config);
      throw new HttpError(401, "Please log in again");
    }
    await startSession(res, db, config, token.userId);
    res.json({ ok: true });
  });

  // Sessions ended on purpose are deleted. Only rotation marks a token as used, so a signed-out
  // device that retries gets a plain 401 instead of looking like a thief.
  router.post("/logout", async (req, res) => {
    await db.refreshToken.deleteMany({ where: { tokenHash: sha256(req.cookies?.ta_rt ?? "") } });
    endSession(res, config);
    res.json({ ok: true });
  });

  /** Sets the password and ends every session and pending reset link, except `keep`. */
  const setPassword = async (userId: string, password: string, keep = "") => {
    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    const now = new Date();
    await db.$transaction([
      db.user.update({ where: { id: userId }, data: { passwordHash } }),
      db.refreshToken.deleteMany({ where: { userId, tokenHash: { not: keep } } }),
      db.passwordReset.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } }),
    ]);
  };

  router.post("/change-password", limited, requireUser(config), async (req, res) => {
    const { current, next } = ChangePasswordBody.parse(req.body);
    const user = await db.user.findUnique({ where: { id: res.locals.userId } });
    if (!user || !(await bcrypt.compare(current, user.passwordHash)))
      throw new HttpError(400, "Your current password is wrong");
    await setPassword(user.id, next, sha256(req.cookies?.ta_rt ?? ""));
    res.json({ ok: true });
  });

  router.post("/delete-account", limited, requireUser(config), async (req, res) => {
    const { password } = DeleteAccountBody.parse(req.body);
    const user = await db.user.findUnique({ where: { id: res.locals.userId } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash)))
      throw new HttpError(400, "Your password is wrong");
    // Watches, alerts, sessions and devices go with the account (cascading deletes).
    await db.user.delete({ where: { id: user.id } });
    endSession(res, config);
    res.json({ ok: true });
  });

  router.post("/forgot", limited, async (req, res) => {
    const { email } = ForgotBody.parse(req.body);
    const user = await db.user.findUnique({ where: { email } });
    if (user) {
      const token = randomToken();
      await db.passwordReset.create({
        data: {
          userId: user.id,
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + RESET_MINUTES * 60 * 1000),
        },
      });
      // Not awaited: the answer must not reveal, by its timing, whether the account exists.
      void sendResetMail(email, `${config.APP_URL}/reset?token=${token}`).catch((error) =>
        console.error("Could not send the reset email:", error),
      );
    }
    res.json({ ok: true });
  });

  router.post("/reset", limited, async (req, res) => {
    const { token, password } = ResetBody.parse(req.body);
    const tokenHash = sha256(token);
    // Claim first, so two requests cannot both use the link.
    const claimed = await db.passwordReset.updateMany({
      where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    if (claimed.count === 0) throw new HttpError(400, "This reset link is invalid or has expired");
    const { user } = await db.passwordReset.findUniqueOrThrow({
      where: { tokenHash },
      include: { user: true },
    });
    await setPassword(user.id, password);
    await startSession(res, db, config, user.id);
    res.json({ user: publicUser(user) });
  });

  router.get("/me", requireUser(config), async (_req, res) => {
    const user = await db.user.findUnique({ where: { id: res.locals.userId } });
    if (!user) throw new HttpError(401, "Please log in");
    res.json({ user: publicUser(user) });
  });

  return router;
}
