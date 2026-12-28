import { IsdLabLogo } from "@/components/IsdLabLogo";

export function Footer() {
  const commitId = process.env.VERCEL_GIT_COMMIT_SHA;
  const deploymentId = process.env.VERCEL_DEPLOYMENT_ID;
  const commitRef = process.env.VERCEL_GIT_COMMIT_REF;
  const versionTag =
    process.env.VERCEL_GIT_COMMIT_TAG ??
    (commitRef && /^v\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(commitRef)
      ? commitRef
      : undefined);

  return (
    <footer className="border-t border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-5 px-5 py-8 text-center sm:flex-row sm:px-8 sm:text-left">
        <div className="flex items-center gap-3">
          <IsdLabLogo className="h-9 w-9" />
          <div>
            <p className="text-sm font-bold">Intelligent Systems Design Lab</p>
            <p className="text-xs text-zinc-500">SRM Institute of Science and Technology</p>
          </div>
        </div>

        <div className="text-xs leading-6 text-zinc-500">
          <p>Designed for smarter laboratory management.</p>
          <p>© 2026 ISD Lab · SRMIST</p>
          <p>
            Made with <span className="text-red-500" aria-label="love">♥</span> by{" "}
            <a
              href="https://harshilmalhotra.in"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-emerald-700 hover:underline dark:text-emerald-400"
            >
              Harshilmalhotra.in
            </a>
          </p>
          {(commitId || deploymentId || versionTag) && (
            <p className="break-all font-mono text-[10px] text-zinc-400">
              {commitId && (
                <>
                  Commit {commitId.slice(0, 7)}
                  {(versionTag || deploymentId) && " · "}
                </>
              )}
              {versionTag && (
                <>
                  Tag {versionTag}
                  {deploymentId && " · "}
                </>
              )}
              {deploymentId && <>Deployment {deploymentId}</>}
            </p>
          )}
        </div>

        <a
          href="https://isdlabsrm.in/"
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm font-semibold text-emerald-700 transition hover:text-emerald-500 dark:text-emerald-400"
        >
          isdlabsrm.in →
        </a>
      </div>
    </footer>
  );
}
