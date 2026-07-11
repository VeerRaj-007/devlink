import { Router, Response } from "express";
import prisma from "../prisma";
import { authenticate, AuthRequest } from "../middleware/auth";

const router = Router();

router.use(authenticate);

// Get repos for a user
router.get("/user/:userId", async (req: AuthRequest, res: Response) => {
  try {
    const repos = await prisma.repo.findMany({
      where: { userId: String(req.params.userId) },
      orderBy: [{ stars: "desc" }, { complexity: "desc" }],
      take: 20,
    });
    res.json({ repos });
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch repos" });
  }
});

export default router;
