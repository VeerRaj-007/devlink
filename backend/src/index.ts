import "dotenv/config";
import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
import cors from "cors";
import authRouter from "./routes/auth";
import usersRouter from "./routes/users";
import reposRouter from "./routes/repos";
import searchRouter from "./routes/search";
import followsRouter from "./routes/follows";
import notificationsRouter from "./routes/notifications";
import "./workers/repoWorker";

const app = express();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST"] },
});

app.use(cors({ origin: "*" }));
app.use(express.json());

// Store userId -> socketId mapping for real-time notifications
const onlineUsers = new Map<string, string>();

// Make io accessible in routes
app.set("io", io);
app.set("onlineUsers", onlineUsers);

app.get("/", (req, res) => {
  res.json({ message: "DevLink API running" });
});

app.use("/auth", authRouter);
app.use("/users", usersRouter);
app.use("/repos", reposRouter);
app.use("/search", searchRouter);
app.use("/follows", followsRouter);
app.use("/notifications", notificationsRouter);

io.on("connection", (socket) => {
  console.log(`User connected: ${socket.id}`);

  // User registers their socket with their userId
  socket.on("register", (userId: string) => {
    onlineUsers.set(userId, socket.id);
    console.log(`User ${userId} registered with socket ${socket.id}`);
  });

  socket.on("disconnect", () => {
    // Remove from online users
    onlineUsers.forEach((socketId, userId) => {
      if (socketId === socket.id) {
        onlineUsers.delete(userId);
      }
    });
    console.log(`User disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 5002;

httpServer.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

export { io, onlineUsers };
