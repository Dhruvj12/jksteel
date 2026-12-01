import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <p className="text-sm font-medium text-accent">404</p>
      <h1 className="mt-1 text-xl font-semibold">Page not found</h1>
      <p className="mt-1 max-w-sm text-sm text-muted">This page doesn&apos;t exist yet or the record was removed.</p>
      <Link href="/" className="mt-5 text-sm font-medium text-accent hover:underline">Back to dashboard</Link>
    </main>
  );
}
