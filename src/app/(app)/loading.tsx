/** Instant skeleton while a tab's server data loads — makes navigation feel immediate. */
export default function Loading() {
  return (
    <main className="animate-pulse px-5 pt-safe">
      <div className="px-1 pt-7 pb-6">
        <div className="h-3 w-36 rounded-full bg-raised" />
        <div className="mt-3 h-9 w-44 rounded-xl bg-raised" />
      </div>
      <div className="h-44 rounded-3xl bg-raised" />
      <div className="mt-4 h-40 rounded-3xl bg-raised" />
      <div className="mt-4 h-16 rounded-3xl bg-raised" />
      <div className="mt-8 flex flex-col gap-3">
        <div className="h-24 rounded-3xl bg-raised" />
        <div className="h-24 rounded-3xl bg-raised" />
      </div>
    </main>
  );
}
