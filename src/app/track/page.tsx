"use client";

import { useRouter } from "next/navigation";
import { useState, FormEvent } from "react";
import { Search } from "lucide-react";
import { Button, Card } from "@/components/ui";

export default function TrackIndexPage() {
  const router = useRouter();
  const [code, setCode] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    router.push(`/track/${encodeURIComponent(clean)}`);
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-14">
      <h1 className="text-2xl font-semibold tracking-tight text-stone-900 sm:text-3xl">
        Track an order or reservation
      </h1>
      <p className="mt-1.5 text-sm text-stone-600">
        Enter the code from your confirmation. Orders start with{" "}
        <span className="font-mono">ORD-</span>, reservations with{" "}
        <span className="font-mono">RES-</span>.
      </p>
      <Card className="mt-6">
        <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
          <label className="flex-1">
            <span className="sr-only">Tracking code</span>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="ORD-7KQ2M4"
              className="w-full rounded-lg border border-stone-300 px-4 py-2.5 font-mono text-sm uppercase"
              maxLength={20}
            />
          </label>
          <Button type="submit" className="sm:w-auto">
            <Search className="h-4 w-4" aria-hidden /> Track
          </Button>
        </form>
      </Card>
    </div>
  );
}
