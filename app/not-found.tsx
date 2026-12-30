import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-zinc-50 px-4">
      <div className="max-w-md w-full bg-white border border-zinc-200 rounded-2xl p-8 text-center shadow-sm">
        <p className="text-sm font-bold text-indigo-600 uppercase tracking-wider">404</p>
        <h1 className="mt-2 text-2xl font-bold text-zinc-900">Page Not Found</h1>
        <p className="mt-2 text-sm text-zinc-600">
          The page you are looking for does not exist or has been moved.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors focus-ring"
          >
            Go to Home
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-zinc-300 bg-white text-zinc-700 text-sm font-medium hover:bg-zinc-50 transition-colors focus-ring"
          >
            Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
