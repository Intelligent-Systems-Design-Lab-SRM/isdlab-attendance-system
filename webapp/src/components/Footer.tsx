import { IsdLabLogo } from "@/components/IsdLabLogo";

export function Footer() {
  return (
    <footer className="border-t border-zinc-200 dark:border-zinc-800/80 bg-white/80 dark:bg-zinc-950/80 backdrop-blur-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
        <div className="flex items-center gap-2.5 text-center sm:text-left">
          <IsdLabLogo className="w-5 h-5 shrink-0" />
          <span>
            ISD Lab Internal Tool <span className="mx-1 text-zinc-400 dark:text-zinc-600">•</span>{" "}
            Made by{" "}
            <a
              href="https://harshilmalhotra.in"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-emerald-700 dark:text-emerald-400 hover:underline"
            >
              Harshil Malhotra (harshilmalhotra.in)
            </a>
          </span>
        </div>
        <span className="text-[11px] text-zinc-500 dark:text-zinc-500">
          attendance.isdlabsrm.in
        </span>
      </div>
    </footer>
  );
}
