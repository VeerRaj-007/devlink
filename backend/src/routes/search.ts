import { Router, Response } from "express";
import prisma from "../prisma";
import { authenticate, AuthRequest } from "../middleware/auth";

const router = Router();

router.use(authenticate);

// Search developers by username or language
router.get("/", async (req: AuthRequest, res: Response) => {
  try {
    const { q, language } = req.query;

    const users = await prisma.user.findMany({
      where: {
        AND: [
          // Exclude current user
          { id: { not: req.userId } },
          // Search by username or name
          q
            ? {
                OR: [
                  { username: { contains: String(q), mode: "insensitive" } },
                  { name: { contains: String(q), mode: "insensitive" } },
                ],
              }
            : {},
          // Filter by language
          language
            ? {
                languages: { has: String(language) },
              }
            : {},
        ],
      },
      select: {
        id: true,
        username: true,
        name: true,
        avatar: true,
        bio: true,
        location: true,
        score: true,
        languages: true,
        githubUrl: true,
        _count: {
          select: {
            repos: true,
            followers: true,
          },
        },
      },
      orderBy: { score: "desc" },
      take: 20,
    });

    res.json({ users });
  } catch (error) {
    res.status(500).json({ error: "Search failed" });
  }
});

export default router;
