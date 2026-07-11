import { Worker, Job } from "bullmq";
import axios from "axios";
import prisma from "../prisma";
import { connection } from "../queues/repoQueue";

interface RepoAnalysisJob {
  userId: string;
  githubUsername: string;
  accessToken: string;
}

interface GitHubRepo {
  id: number;
  name: string;
  description: string | null;
  html_url: string;
  stargazers_count: number;
  forks_count: number;
  language: string | null;
  topics: string[];
  size: number;
  has_readme: boolean;
  updated_at: string;
  fork: boolean;
}

// Calculate complexity score for a single repo
function calculateRepoComplexity(repo: GitHubRepo): number {
  let score = 0;

  // Stars are a signal of quality
  score += Math.min(repo.stargazers_count * 2, 20);

  // Forks mean people are using it
  score += Math.min(repo.forks_count * 3, 15);

  // Size indicates actual work done
  if (repo.size > 100) score += 5;
  if (repo.size > 1000) score += 10;
  if (repo.size > 10000) score += 15;

  // Topics show the developer thinks about metadata
  score += Math.min(repo.topics.length * 2, 10);

  // Description shows communication skills
  if (repo.description) score += 5;

  // Not a fork — original work
  if (!repo.fork) score += 10;

  return score;
}

// Calculate overall dev score
function calculateDevScore(repos: GitHubRepo[]): number {
  const ownRepos = repos.filter((r) => !r.fork);
  if (ownRepos.length === 0) return 0;

  const totalComplexity = ownRepos.reduce((sum, repo) => {
    return sum + calculateRepoComplexity(repo);
  }, 0);

  // Base score from number of repos
  const repoScore = Math.min(ownRepos.length * 3, 30);

  // Average complexity
  const avgComplexity = totalComplexity / ownRepos.length;

  return Math.round(repoScore + avgComplexity);
}

// Get top languages from repos
function getTopLanguages(repos: GitHubRepo[]): string[] {
  const languageCount: Record<string, number> = {};

  repos.forEach((repo) => {
    if (repo.language) {
      languageCount[repo.language] = (languageCount[repo.language] || 0) + 1;
    }
  });

  return Object.entries(languageCount)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([lang]) => lang);
}

export const repoWorker = new Worker<RepoAnalysisJob>(
  "repo-analysis",
  async (job: Job<RepoAnalysisJob>) => {
    const { userId, githubUsername, accessToken } = job.data;

    console.log(`Analyzing repos for ${githubUsername}...`);

    try {
      // Fetch all repos from GitHub
      const reposResponse = await axios.get(
        `https://api.github.com/users/${githubUsername}/repos?per_page=100&sort=updated`,
        {
          headers: {
            Authorization: `Bearer ${accessToken}`,
            Accept: "application/vnd.github.mercy-preview+json", // enables topics
          },
        },
      );

      const repos: GitHubRepo[] = reposResponse.data;

      // Calculate scores
      const devScore = calculateDevScore(repos);
      const topLanguages = getTopLanguages(repos);

      // Save repos to database
      for (const repo of repos) {
        const complexity = calculateRepoComplexity(repo);

        await prisma.repo.upsert({
          where: { githubId: repo.id },
          update: {
            name: repo.name,
            description: repo.description,
            url: repo.html_url,
            stars: repo.stargazers_count,
            forks: repo.forks_count,
            language: repo.language,
            topics: repo.topics || [],
            complexity,
          },
          create: {
            githubId: repo.id,
            name: repo.name,
            description: repo.description,
            url: repo.html_url,
            stars: repo.stargazers_count,
            forks: repo.forks_count,
            language: repo.language,
            topics: repo.topics || [],
            complexity,
            userId,
          },
        });
      }

      // Update user with score and languages
      await prisma.user.update({
        where: { id: userId },
        data: {
          score: devScore,
          languages: topLanguages,
          githubAccessToken: null, // clear token after use
        },
      });

      console.log(
        `Done! ${githubUsername} scored ${devScore} with languages: ${topLanguages.join(", ")}`,
      );
    } catch (error) {
      console.error(`Failed to analyze repos for ${githubUsername}:`, error);
      throw error; // BullMQ will retry
    }
  },
  { connection },
);

repoWorker.on("completed", (job) => {
  console.log(`Repo analysis completed for job ${job.id}`);
});

repoWorker.on("failed", (job, err) => {
  console.error(`Repo analysis failed for job ${job?.id}:`, err);
});
