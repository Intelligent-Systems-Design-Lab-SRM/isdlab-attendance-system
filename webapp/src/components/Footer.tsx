import { IsdLabLogo } from "@/components/IsdLabLogo";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-[var(--ds-border)] bg-[var(--ds-bg)]">
      <div className="px-4 py-4 lg:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <IsdLabLogo className="h-8 w-8" />
            <div>
              <p className="text-xs font-semibold text-[var(--ds-text)]">
                Intelligent Systems Design Lab
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--ds-text-muted)]">
                SRM Institute of Science and Technology
              </p>
            </div>
          </div>

          <a
            href="https://isdlabsrm.in/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[var(--ds-accent)] hover:underline"
          >
            isdlabsrm.in
          </a>
        </div>

        <div className="mt-3 flex flex-col gap-1 border-t border-[var(--ds-border)] pt-3 text-[11px] text-[var(--ds-text-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>© 2026 ISD Lab · SRMIST</p>
          <p>
            Designed &amp; developed by{" "}
            <a
              href="https://harshilmalhotra.dev/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-[var(--ds-text-secondary)] hover:text-[var(--ds-accent)]"
            >
              Harshil Malhotra
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
