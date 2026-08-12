import { Card } from '@/components/ui';
import { Wordmark } from '@/components/game/Wordmark';

/**
 * Shown when the app has no Supabase credentials.
 *
 * A blank screen plus a console error is the classic first-run experience for
 * a project like this. Since the whole point of the deployment guide is that
 * someone can go from clone to playing, the misconfiguration case gets a real
 * screen that says exactly which file to create and what to put in it.
 */
export function SetupRequired() {
  return (
    <main className="flex min-h-dvh items-center justify-center p-5">
      <Card strong className="w-full max-w-lg">
        <Wordmark className="mb-6" />

        <h1 className="mb-2 text-2xl font-bold text-white">Almost there</h1>
        <p className="mb-5 text-sm text-slate-400">
          Atlas Rally needs a Supabase project to store rooms and sync players. It is free and
          takes about three minutes to set up.
        </p>

        <ol className="mb-5 space-y-3 text-sm text-slate-300">
          <li className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-beacon-400/15 text-xs font-bold text-beacon-300">
              1
            </span>
            <span>
              Create a free project at{' '}
              <a
                href="https://supabase.com/dashboard"
                target="_blank"
                rel="noopener noreferrer"
                className="text-beacon-300 underline underline-offset-2"
              >
                supabase.com/dashboard
              </a>
            </span>
          </li>
          <li className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-beacon-400/15 text-xs font-bold text-beacon-300">
              2
            </span>
            <span>
              Run every file in <code className="text-beacon-300">supabase/migrations</code> in the
              SQL Editor, in numerical order
            </span>
          </li>
          <li className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-beacon-400/15 text-xs font-bold text-beacon-300">
              3
            </span>
            <span>
              Enable <b>Anonymous sign-ins</b> under Authentication → Sign In / Providers
            </span>
          </li>
          <li className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-beacon-400/15 text-xs font-bold text-beacon-300">
              4
            </span>
            <span>
              Copy <code className="text-beacon-300">.env.example</code> to{' '}
              <code className="text-beacon-300">.env</code> and fill in your project URL and anon
              key
            </span>
          </li>
        </ol>

        <div className="rounded-xl bg-abyss-950/70 p-4 font-mono text-xs text-slate-400">
          <div className="mb-1.5 text-[10px] tracking-wider text-slate-500 uppercase">.env</div>
          VITE_SUPABASE_URL=https://xxxx.supabase.co
          <br />
          VITE_SUPABASE_ANON_KEY=eyJhbGci...
        </div>

        <p className="mt-4 text-xs text-slate-500">
          Full instructions, including free deployment to Cloudflare Pages, are in{' '}
          <code>README.md</code>.
        </p>
      </Card>
    </main>
  );
}
