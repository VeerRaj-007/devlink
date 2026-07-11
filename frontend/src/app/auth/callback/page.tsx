"use client";

import { Suspense } from "react";
import { useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";

function CallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const hasRun = useRef(false);

  useEffect(() => {
    if (hasRun.current) return;
    hasRun.current = true;

    const token = searchParams.get("token");
    const error = searchParams.get("error");

    if (error) {
      router.push("/login?error=" + error);
      return;
    }

    if (!token) {
      router.push("/login");
      return;
    }

    const payload = JSON.parse(atob(token.split(".")[1]));

    fetch(
      `${process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:5002"}/users/${payload.userId}`,
      { headers: { Authorization: `Bearer ${token}` } },
    )
      .then((r) => r.json())
      .then((data) => {
        if (data.user) {
          login(token, data.user);
          router.push("/dashboard");
        } else {
          router.push("/login");
        }
      })
      .catch(() => router.push("/login"));
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#0f0f0f]">
      <p className="text-gray-500 text-sm">Signing you in...</p>
    </main>
  );
}

export default function CallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#0f0f0f]">
          <p className="text-gray-500 text-sm">Loading...</p>
        </main>
      }
    >
      <CallbackContent />
    </Suspense>
  );
}
