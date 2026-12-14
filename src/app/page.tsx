import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16 text-stone-900">
      <p className="mb-3 text-sm font-semibold uppercase tracking-wide text-teal-700">For tuition centres</p>
      <h1 className="text-4xl font-semibold leading-tight sm:text-5xl">
        Print-ready English worksheets, with answer keys, in under a minute.
      </h1>
      <p className="mt-5 text-lg text-stone-600">
        Pick the board, class and topic. Get a CBSE or ICSE-style worksheet with a full answer key, branded with your
        centre&apos;s logo, ready to photocopy on A4.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/signup" className="rounded-md bg-teal-700 px-5 py-3 font-medium text-white hover:bg-teal-800">
          Start free
        </Link>
        <Link href="/login" className="rounded-md border border-stone-300 bg-white px-5 py-3 font-medium hover:bg-stone-50">
          Log in
        </Link>
      </div>
      <ul className="mt-12 grid gap-4 text-sm text-stone-600 sm:grid-cols-3">
        <li><b className="block text-stone-900">Board formats</b>Editing, omission, transformation, comprehension and writing tasks.</li>
        <li><b className="block text-stone-900">Answer key included</b>Model answers, marks and a rubric for writing.</li>
        <li><b className="block text-stone-900">Your branding</b>Centre logo and contact details on every page.</li>
      </ul>
    </main>
  );
}
