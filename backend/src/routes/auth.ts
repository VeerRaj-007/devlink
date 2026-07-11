import { Router, Request, Response } from "express";
import axios from "axios";
import jwt from "jsonwebtoken";
import prisma from "../prisma";
import { repoQueue } from "../queues/repoQueue";

const router = Router();

const JWT_SECRET = process.env.JWT_SECRET || "devlink_secret";
const GITHUB_CLIENT_ID = process.env.GITHUB_CLIENT_ID!;
const GITHUB_CLIENT_SECRET = process.env.GITHUB_CLIENT_SECRET!;
const GITHUB_CALLBACK_URL = process.env.GITHUB_CALLBACK_URL!;
const FRONTEND_URL = process.env.FRONTEND_URL!;

// Step 1 — Redirect user to GitHub
router.get("/github", (req: Request, res: Response) => {
  const githubAuthUrl = `https://github.com/login/oauth/authorize?client_id=${GITHUB_CLIENT_ID}&redirect_uri=${GITHUB_CALLBACK_URL}&scope=read:user,user:email,public_repo`;
  res.redirect(githubAuthUrl);
});

// Step 2 — GitHub redirects back with code
router.get("/github/callback", async (req: Request, res: Response) => {
  const { code } = req.query;

  if (!code) {
    res.redirect(`${FRONTEND_URL}/login?error=no_code`);
    return;
  }

  try {
    // Exchange code for access token
    const tokenResponse = await axios.post(
      "https://github.com/login/oauth/access_token",
      {
        client_id: GITHUB_CLIENT_ID,
        client_secret: GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: GITHUB_CALLBACK_URL,
      },
      { headers: { Accept: "application/json" } },
    );

    const accessToken = tokenResponse.data.access_token;

    if (!accessToken) {
      res.redirect(`${FRONTEND_URL}/login?error=no_token`);
      return;
    }

    // Fetch GitHub user profile
    const [profileResponse, emailsResponse] = await Promise.all([
      axios.get("https://api.github.com/user", {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
      axios.get("https://api.github.com/user/emails", {
        headers: { Authorization: `Bearer ${accessToken}` },
      }),
    ]);

    const githubUser = profileResponse.data;
    const emails = emailsResponse.data;
    const primaryEmail = emails.find((e: any) => e.primary)?.email || null;

    // Create or update user in database
    const user = await prisma.user.upsert({
      where: { githubId: String(githubUser.id) },
      update: {
        username: githubUser.login,
        name: githubUser.name || null,
        email: primaryEmail,
        avatar: githubUser.avatar_url || null,
        bio: githubUser.bio || null,
        location: githubUser.location || null,
        githubUrl: githubUser.html_url || null,
      },
      create: {
        githubId: String(githubUser.id),
        username: githubUser.login,
        name: githubUser.name || null,
        email: primaryEmail,
        avatar: githubUser.avatar_url || null,
        bio: githubUser.bio || null,
        location: githubUser.location || null,
        githubUrl: githubUser.html_url || null,
      },
    });

    // Store GitHub access token temporarily to analyze repos
    // We'll use this in the background job
    await prisma.user.update({
      where: { id: user.id },
      data: { githubAccessToken: accessToken },
    });

    await repoQueue.add("analyze-repos", {
      userId: user.id,
      githubUsername: user.username,
      accessToken,
    });

    console.log(`Queued repo analysis for ${user.username}`);

    // Generate our own JWT
    const token = jwt.sign(
      { userId: user.id, username: user.username },
      JWT_SECRET,
      { expiresIn: "7d" },
    );

    // Redirect to frontend with token
    res.redirect(`${FRONTEND_URL}/auth/callback?token=${token}`);
  } catch (error) {
    console.error("GitHub OAuth error:", error);
    res.redirect(`${FRONTEND_URL}/login?error=oauth_failed`);
  }
});

export default router;
