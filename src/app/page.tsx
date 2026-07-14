import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { Button } from "~/components/ui/button";
import { auth } from "~/server/auth";

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session) redirect("/dashboard");

  return (
    <main className="min-h-screen bg-gradient-to-b from-emerald-50 to-white text-slate-900">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-6">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500 font-bold text-white">
            W
          </div>
          <span className="text-lg font-semibold">Wavora</span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/login">
            <Button variant="ghost">Log in</Button>
          </Link>
          <Link href="/signup">
            <Button className="bg-emerald-600 hover:bg-emerald-700">
              Get started
            </Button>
          </Link>
        </div>
      </header>

      <section className="mx-auto max-w-3xl px-6 py-24 text-center">
        <span className="inline-block rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700">
          WhatsApp Business Platform · Cloud API
        </span>
        <h1 className="mt-6 text-5xl font-bold tracking-tight sm:text-6xl">
          Bulk WhatsApp marketing,
          <span className="text-emerald-600"> done right.</span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-slate-600">
          Manage your audience, build approved templates, and run scheduled
          campaigns with live cost estimates — while respecting the 24-hour
          free-reply window, consent, and automated replies.
        </p>
        <div className="mt-10 flex justify-center gap-4">
          <Link href="/signup">
            <Button size="lg" className="bg-emerald-600 hover:bg-emerald-700">
              Start free
            </Button>
          </Link>
          <Link href="/login">
            <Button size="lg" variant="outline">
              Log in
            </Button>
          </Link>
        </div>

        <div className="mt-20 grid gap-6 text-left sm:grid-cols-3">
          {[
            {
              title: "Live cost estimates",
              body: "See exactly what a campaign costs per country before you send.",
            },
            {
              title: "24h free window",
              body: "Know when free-form replies are free vs. template-only.",
            },
            {
              title: "Automated replies",
              body: "Keyword, welcome, and away rules that respect the window.",
            },
          ].map((f) => (
            <div
              key={f.title}
              className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <h3 className="font-semibold text-slate-900">{f.title}</h3>
              <p className="mt-2 text-sm text-slate-600">{f.body}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
