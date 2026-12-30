export function TitleEmblem() {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative flex items-center justify-center">
        <img
          src="/logo.png"
          alt="لوگوی چوگان جهنمی"
          className="h-28 w-28 sm:h-36 sm:w-36 rounded-3xl object-cover shadow-[0_12px_32px_rgba(249,115,22,0.5)] ring-2 ring-amber-400/60"
        />
      </div>

      <div className="text-center">
        <h1
          className="text-4xl sm:text-5xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-amber-200 via-orange-400 to-red-500 drop-shadow-[0_4px_16px_rgba(234,88,12,0.6)]"
          style={{ textWrap: 'balance' }}
        >
          چوگان جهنمی
        </h1>
        <p className="mt-1 text-sm text-amber-100/85">
          نبرد استراتژیک و طنز PVP تیمی در ۷ سرزمین برای تصاحب سودو
        </p>
      </div>
    </div>
  );
}
