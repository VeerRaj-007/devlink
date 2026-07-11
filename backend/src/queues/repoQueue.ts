import { Queue } from "bullmq";

const connection = {
  host: "localhost",
  port: 6379,
};

export const repoQueue = new Queue("repo-analysis", { connection });

export { connection };
