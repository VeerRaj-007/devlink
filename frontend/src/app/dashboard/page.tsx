"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useAuth } from "@/context/AuthContext";

const BACKEND_URL =
  process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5002";

interface User {
  id: string;
  username: string;
  name?: string;
  avatar?: string;
  bio?: string;
  location?: string;
  githubUrl?: string;
  score: number;
  languages: string[];
  _count: {
    repos: number;
    followers: number;
    following: number;
  };
}

interface Repo {
  id: string;
  name: string;
  description?: string;
  url: string;
  stars: number;
  forks: number;
  language?: string;
  topics: string[];
  complexity: number;
}

interface Notification {
  id: string;
  message: string;
  read: boolean;
  createdAt: string;
}

function ProfileSkeleton() {
  return (
    <div className="bg-[#1e1e1e] border border-[#3d3d3d] rounded-xl p-6 mb-6 animate-pulse">
      <div className="flex items-start gap-6">
        <div className="w-20 h-20 rounded-full bg-[#2d2d2d] shrink-0" />
        <div className="flex-1">
          <div className="flex items-start justify-between">
            <div className="space-y-2">
              <div className="h-5 bg-[#2d2d2d] rounded w-32" />
              <div className="h-3 bg-[#2d2d2d] rounded w-24" />
            </div>
            <div className="h-8 w-12 bg-[#2d2d2d] rounded" />
          </div>
          <div className="flex gap-6 mt-5">
            <div className="h-3 bg-[#2d2d2d] rounded w-16" />
            <div className="h-3 bg-[#2d2d2d] rounded w-16" />
            <div className="h-3 bg-[#2d2d2d] rounded w-16" />
          </div>
          <div className="flex gap-2 mt-4">
            <div className="h-5 bg-[#2d2d2d] rounded-full w-20" />
            <div className="h-5 bg-[#2d2d2d] rounded-full w-24" />
            <div className="h-5 bg-[#2d2d2d] rounded-full w-16" />
          </div>
        </div>
      </div>
    </div>
  );
}

function RepoSkeleton() {
  return (
    <div className="bg-[#1e1e1e] border border-[#3d3d3d] rounded-lg p-4 animate-pulse">
      <div className="flex items-start justify-between mb-2">
        <div className="h-4 bg-[#2d2d2d] rounded w-28" />
        <div className="h-3 bg-[#2d2d2d] rounded w-12" />
      </div>
      <div className="h-3 bg-[#2d2d2d] rounded w-full mb-1" />
      <div className="h-3 bg-[#2d2d2d] rounded w-3/4 mb-3" />
      <div className="flex gap-2">
        <div className="h-3 bg-[#2d2d2d] rounded w-16" />
        <div className="h-3 bg-[#2d2d2d] rounded w-12" />
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const router = useRouter();
  const { user, token, logout } = useAuth();

  const [profile, setProfile] = useState<User | null>(null);
  const [repos, setRepos] = useState<Repo[]>([]);
  const [searchResults, setSearchResults] = useState<User[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});

  // Separate loading states per section
  const [profileLoading, setProfileLoading] = useState(true);
  const [reposLoading, setReposLoading] = useState(true);

  const fetchProfile = useCallback(async () => {
    if (!user || !token) return null;
    try {
      const res = await fetch(`${BACKEND_URL}/users/${user.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      return data.user || null;
    } catch {
      return null;
    }
  }, [user, token]);

  const fetchRepos = useCallback(async () => {
    if (!user || !token) return [];
    try {
      const res = await fetch(`${BACKEND_URL}/repos/user/${user.id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      return data.repos || [];
    } catch {
      return [];
    }
  }, [user, token]);

  const fetchNotifications = useCallback(async () => {
    if (!token) return [];
    try {
      const res = await fetch(`${BACKEND_URL}/notifications`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      return (data.notifications || []) as Notification[];
    } catch {
      return [];
    }
  }, [token]);

  useEffect(() => {
    if (!user || !token) {
      router.push("/login");
      return;
    }

    let cancelled = false;

    // Load each section independently — don't block on each other
    fetchProfile().then((data) => {
      if (!cancelled) {
        setProfile(data);
        setProfileLoading(false);
      }
    });

    fetchRepos().then((data) => {
      if (!cancelled) {
        setRepos(data);
        setReposLoading(false);
      }
    });

    fetchNotifications().then((data) => {
      if (!cancelled) {
        setNotifications(data);
        setUnreadCount(data.filter((n: Notification) => !n.read).length);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [user, token, router, fetchProfile, fetchRepos, fetchNotifications]);

  const handleSearch = async (q: string) => {
    setSearchQuery(q);
    if (!q.trim() || !token) {
      setSearchResults([]);
      return;
    }
    setIsSearching(true);
    try {
      const res = await fetch(
        `${BACKEND_URL}/search?q=${encodeURIComponent(q)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const data = await res.json();
      setSearchResults(data.users || []);
    } catch {
      console.error("Search failed");
    } finally {
      setIsSearching(false);
    }
  };

  const handleFollow = async (targetUserId: string) => {
    if (!token) return;
    const isFollowing = followingMap[targetUserId];
    setFollowingMap((prev) => ({ ...prev, [targetUserId]: !isFollowing }));
    try {
      await fetch(`${BACKEND_URL}/follows/${targetUserId}`, {
        method: isFollowing ? "DELETE" : "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      setFollowingMap((prev) => ({ ...prev, [targetUserId]: isFollowing }));
    }
  };

  const handleNotificationClick = () => {
    setShowNotifications(!showNotifications);
    if (unreadCount > 0) {
      fetch(`${BACKEND_URL}/notifications/read`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token!}` },
      }).then(() => setUnreadCount(0));
    }
  };

  // Page shows immediately — no full-page loading screen
  return (
    <main className="min-h-screen bg-[#0f0f0f]">
      {/* Navbar — instant */}
      <div className="flex items-center justify-between px-8 py-4 border-b border-[#2d2d2d] relative">
        <h1 className="text-white font-bold text-xl">DevLink</h1>
        <div className="flex items-center gap-4">
          <span className="text-gray-400 text-sm" suppressHydrationWarning>
            {user?.username}
          </span>

          {/* Notification Bell */}
          <button
            onClick={handleNotificationClick}
            className="relative text-gray-400 hover:text-white transition"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs w-4 h-4 rounded-full flex items-center justify-center">
                {unreadCount}
              </span>
            )}
          </button>

          {/* Notifications Dropdown */}
          {showNotifications && (
            <div className="absolute top-14 right-20 bg-[#1e1e1e] border border-[#3d3d3d] rounded-xl w-80 z-50 shadow-xl">
              <div className="px-4 py-3 border-b border-[#3d3d3d]">
                <p className="text-white font-semibold text-sm">
                  Notifications
                </p>
              </div>
              <div className="max-h-80 overflow-y-auto">
                {notifications.length === 0 ? (
                  <p className="text-gray-600 text-sm p-4">
                    No notifications yet.
                  </p>
                ) : (
                  notifications.map((notif) => (
                    <div
                      key={notif.id}
                      className={`px-4 py-3 border-b border-[#2d2d2d] ${!notif.read ? "bg-blue-500/5" : ""}`}
                    >
                      <p className="text-gray-300 text-sm">{notif.message}</p>
                      <p className="text-gray-600 text-xs mt-1">
                        {new Date(notif.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          <button
            onClick={logout}
            className="text-gray-500 hover:text-white text-sm transition"
          >
            Logout
          </button>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-8 py-8">
        {/* Profile — skeleton while loading, real data when ready */}
        {profileLoading ? (
          <ProfileSkeleton />
        ) : profile ? (
          <div className="bg-[#1e1e1e] border border-[#3d3d3d] rounded-xl p-6 mb-6">
            <div className="flex items-start gap-6">
              {profile.avatar && (
                <Image
                  src={profile.avatar}
                  alt={profile.username}
                  width={80}
                  height={80}
                  className="rounded-full"
                />
              )}
              <div className="flex-1">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-white text-xl font-bold">
                      {profile.name || profile.username}
                    </h2>
                    <p className="text-gray-400 text-sm">@{profile.username}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-blue-400">
                      {profile.score}
                    </p>
                    <p className="text-gray-500 text-xs">Dev Score</p>
                  </div>
                </div>

                {profile.bio && (
                  <p className="text-gray-400 text-sm mt-2">{profile.bio}</p>
                )}
                {profile.location && (
                  <p className="text-gray-500 text-xs mt-1">
                    {profile.location}
                  </p>
                )}

                <div className="flex gap-6 mt-4">
                  <div>
                    <span className="text-white font-semibold">
                      {profile._count.repos}
                    </span>
                    <span className="text-gray-500 text-sm ml-1">repos</span>
                  </div>
                  <div>
                    <span className="text-white font-semibold">
                      {profile._count.followers}
                    </span>
                    <span className="text-gray-500 text-sm ml-1">
                      followers
                    </span>
                  </div>
                  <div>
                    <span className="text-white font-semibold">
                      {profile._count.following}
                    </span>
                    <span className="text-gray-500 text-sm ml-1">
                      following
                    </span>
                  </div>
                </div>

                {profile.languages.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-4">
                    {profile.languages.map((lang) => (
                      <span
                        key={lang}
                        className="text-xs bg-[#2d2d2d] text-blue-400 border border-blue-400/20 px-2 py-0.5 rounded-full"
                      >
                        {lang}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {profile.githubUrl && (
              <div className="mt-4 pt-4 border-t border-[#3d3d3d]">
                <a
                  href={profile.githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-gray-400 hover:text-white text-sm transition"
                >
                  View GitHub Profile →
                </a>
              </div>
            )}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-6">
          {/* Repos — skeleton while loading */}
          <div>
            <h3 className="text-white font-semibold mb-3">Your Repos</h3>
            <div className="flex flex-col gap-3">
              {reposLoading ? (
                [1, 2, 3].map((i) => <RepoSkeleton key={i} />)
              ) : repos.length === 0 ? (
                <p className="text-gray-600 text-sm">No repos analyzed yet.</p>
              ) : (
                repos.map((repo) => (
                  <a
                    key={repo.id}
                    href={repo.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-[#1e1e1e] border border-[#3d3d3d] rounded-lg p-4 hover:border-[#555] transition"
                  >
                    <div className="flex items-start justify-between">
                      <h4 className="text-white text-sm font-semibold">
                        {repo.name}
                      </h4>
                      <div className="flex items-center gap-2 text-gray-500 text-xs">
                        <span>★ {repo.stars}</span>
                        <span>⑂ {repo.forks}</span>
                      </div>
                    </div>
                    {repo.description && (
                      <p className="text-gray-500 text-xs mt-1 line-clamp-2">
                        {repo.description}
                      </p>
                    )}
                    <div className="flex items-center gap-2 mt-2">
                      {repo.language && (
                        <span className="text-xs text-blue-400">
                          {repo.language}
                        </span>
                      )}
                      <span className="text-xs text-gray-600">
                        Score: {repo.complexity}
                      </span>
                    </div>
                  </a>
                ))
              )}
            </div>
          </div>

          {/* Search — always instant */}
          <div>
            <h3 className="text-white font-semibold mb-3">
              Discover Developers
            </h3>

            <input
              type="text"
              placeholder="Search by username or language..."
              value={searchQuery}
              onChange={(e) => handleSearch(e.target.value)}
              className="w-full bg-[#2d2d2d] text-white placeholder-gray-600 border border-[#3d3d3d] rounded-lg px-4 py-2.5 text-sm outline-none focus:border-blue-500 transition mb-3"
            />

            <div className="flex flex-col gap-3">
              {isSearching && (
                <p className="text-gray-500 text-sm">Searching...</p>
              )}

              {!isSearching && searchQuery && searchResults.length === 0 && (
                <p className="text-gray-600 text-sm">No developers found.</p>
              )}

              {!searchQuery && (
                <p className="text-gray-600 text-sm">
                  Search for developers by name or stack.
                </p>
              )}

              {searchResults.map((dev) => (
                <div
                  key={dev.id}
                  className="bg-[#1e1e1e] border border-[#3d3d3d] rounded-lg p-4"
                >
                  <div className="flex items-center gap-3">
                    {dev.avatar && (
                      <Image
                        src={dev.avatar}
                        alt={dev.username}
                        width={40}
                        height={40}
                        className="rounded-full"
                      />
                    )}
                    <div className="flex-1">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-white text-sm font-semibold">
                            {dev.name || dev.username}
                          </p>
                          <p className="text-gray-500 text-xs">
                            @{dev.username}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-blue-400 text-sm font-bold">
                            {dev.score}
                          </span>
                          <button
                            onClick={() => handleFollow(dev.id)}
                            className={`text-xs px-3 py-1 rounded-full transition ${
                              followingMap[dev.id]
                                ? "bg-[#3d3d3d] text-gray-400 hover:text-red-400"
                                : "bg-blue-600 hover:bg-blue-700 text-white"
                            }`}
                          >
                            {followingMap[dev.id] ? "Following" : "Follow"}
                          </button>
                        </div>
                      </div>
                      {dev.languages.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {dev.languages.slice(0, 4).map((lang) => (
                            <span
                              key={lang}
                              className="text-xs bg-[#2d2d2d] text-gray-400 px-1.5 py-0.5 rounded"
                            >
                              {lang}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
