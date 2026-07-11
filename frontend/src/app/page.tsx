"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

export default function Home() {
  const router = useRouter();
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      router.push("/dashboard");
    } else {
      router.push("/login");
    }
  }, [user, router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0f0f0f]">
      <p className="text-gray-500 text-sm">Loading...</p>
    </main>
  );
}
