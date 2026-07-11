import { Router, Response } from "express";
import prisma from "../prisma";
import { authenticate, AuthRequest } from "../middleware/auth";

const router = Router();

router.use(authenticate);

// Follow a user
router.post("/:userId", async (req: AuthRequest, res: Response) => {
  try {
    const followingId = String(req.params.userId);
    const followerId = req.userId!;

    if (followerId === followingId) {
      res.status(400).json({ error: "Cannot follow yourself" });
      return;
    }

    // Check if already following
    const existing = await prisma.follow.findUnique({
      where: {
        followerId_followingId: { followerId, followingId },
      },
    });

    if (existing) {
      res.status(400).json({ error: "Already following" });
      return;
    }

    // Create follow
    await prisma.follow.create({
      data: { followerId, followingId },
    });

    // Create notification for the followed user
    const follower = await prisma.user.findUnique({
      where: { id: followerId },
      select: { username: true },
    });

    await prisma.notification.create({
      data: {
        type: "follow",
        message: `${follower?.username} started following you`,
        userId: followingId,
      },
    });

    // Send real-time notification if user is online
    const io = req.app.get("io");
    const onlineUsers = req.app.get("onlineUsers");
    const targetSocketId = onlineUsers.get(followingId);

    if (targetSocketId) {
      io.to(targetSocketId).emit("notification", {
        type: "follow",
        message: `${follower?.username} started following you`,
      });
    }

    res.json({ message: "Following successfully" });
  } catch (error) {
    res.status(500).json({ error: "Failed to follow user" });
  }
});

// Unfollow a user
router.delete("/:userId", async (req: AuthRequest, res: Response) => {
  try {
    const followingId = String(req.params.userId);
    const followerId = req.userId!;

    await prisma.follow.deleteMany({
      where: { followerId, followingId },
    });

    res.json({ message: "Unfollowed successfully" });
  } catch (error) {
    res.status(500).json({ error: "Failed to unfollow user" });
  }
});

// Check if following a user
router.get("/check/:userId", async (req: AuthRequest, res: Response) => {
  try {
    const followingId = String(req.params.userId);
    const followerId = req.userId!;

    const follow = await prisma.follow.findUnique({
      where: {
        followerId_followingId: { followerId, followingId },
      },
    });

    res.json({ isFollowing: !!follow });
  } catch (error) {
    res.status(500).json({ error: "Failed to check follow status" });
  }
});

export default router;
