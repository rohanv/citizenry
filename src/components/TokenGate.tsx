import { Mark } from '@/components/BrandMark'
import { CATALOG_SLOTS } from '@/data/generateIssues'

export function TokenGate({ reason }: { reason: 'missing' | 'rejected' }) {
  const rejected = reason === 'rejected'
  return (
    <main className="gate-bg relative grid min-h-dvh place-items-center px-4 py-10">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(ellipse at 50% 36%, rgba(31,111,106,0.22), transparent 52%), radial-gradient(rgba(244,240,232,0.09) 1px, transparent 1px)',
          backgroundSize: 'auto, 22px 22px',
        }}
      />
      <section className="relative w-full max-w-xl rounded-[28px] border border-glass bg-paper px-6 py-7 text-ink shadow-panel sm:px-8 sm:py-8">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-2xl bg-ink">
            <Mark className="size-7" ink="#f4f0e8" />
          </span>
          <div>
            <p className="font-serif text-2xl leading-none tracking-tight">Common Ground</p>
            <p className="mt-1 text-sm text-mist">A living map of neighbourhood care</p>
          </div>
        </div>

        <h1 className="mt-6 font-serif text-[1.85rem] leading-[1.15] tracking-tight text-balance">
          {rejected ? 'Mapbox did not accept this token.' : 'London is ready to draw.'}
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-ink/80">
          {rejected
            ? 'Check that the value is a public token (it starts with pk.), that this page’s origin is allowed, and that the dev server was restarted after you saved .env.'
            : 'Add a Mapbox token and the streets, the reports, and search come on. The token is a public key and stays in a local file that is not committed.'}
        </p>

        <ol className="mt-6 space-y-3 text-sm">
          <li className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs text-paper">
              1
            </span>
            <span>
              Copy <code className="rounded bg-paper-2 px-1.5 py-0.5">.env.example</code> to{' '}
              <code className="rounded bg-paper-2 px-1.5 py-0.5">.env</code>
            </span>
          </li>
          <li className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs text-paper">
              2
            </span>
            <span>
              Set <code className="rounded bg-paper-2 px-1.5 py-0.5">VITE_MAPBOX_ACCESS_TOKEN</code>
            </span>
          </li>
          <li className="flex gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs text-paper">
              3
            </span>
            <span>
              Restart <code className="rounded bg-paper-2 px-1.5 py-0.5">npm run dev</code>
            </span>
          </li>
        </ol>

        <pre className="mt-5 overflow-x-auto rounded-2xl bg-ink px-4 py-3 text-[13px] leading-relaxed text-paper">
          <code>VITE_MAPBOX_ACCESS_TOKEN=pk.your_token_here</code>
        </pre>

        <p className="mt-4 text-sm leading-relaxed text-mist">
          Create a token at{' '}
          <a
            className="text-sea underline decoration-sea/30 underline-offset-2 hover:decoration-sea"
            href="https://account.mapbox.com/access-tokens/"
            target="_blank"
            rel="noreferrer"
          >
            account.mapbox.com
          </a>
          . The default public token can read the dark map style and geocode UK places. If the
          basemap stays blank, allow this dev origin on the token.
        </p>
        <p className="mt-4 text-xs leading-relaxed text-mist">
          This prototype draws {CATALOG_SLOTS.length} simulated reports on real Greater London streets. Nothing
          here is a live council case. Street geometry © OpenStreetMap contributors.
        </p>
      </section>
    </main>
  )
}
