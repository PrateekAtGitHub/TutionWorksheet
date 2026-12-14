import Link from "next/link";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-stone-100 px-4 py-10 text-stone-900">
      <Link href="/" className="mb-6 text-sm font-semibold text-teal-800">Worksheet Studio</Link>
      <div className="w-full max-w-sm rounded-lg border border-stone-200 bg-white p-6 shadow-sm">{children}</div>
    </div>
  );
}
