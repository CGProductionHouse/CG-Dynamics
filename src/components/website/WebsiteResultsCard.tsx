import type { ReactNode } from 'react'
import { formatNumber } from '../../lib/reportStats'
import { websiteDiscoveryHighlights } from '../../lib/websiteTrafficHighlights'
import type { WebsiteReport } from '../../lib/websitePerformance'

export const websiteStatClass = 'min-w-0 rounded-xl border border-[#d7dfd5] bg-white p-4 text-left sm:p-5'
export const websiteInsetClass = 'px-5 sm:px-7'

export function WebsiteResultsCard({ children, host, title = 'Website performance', controls, footer }: {
  children?: ReactNode
  host?: string
  title?: string
  controls?: ReactNode
  footer?: ReactNode
}) {
  return <section aria-label={title} className="mb-6 overflow-hidden rounded-2xl border border-[#d7dfd5] bg-[#f8faf6] text-[#172d24] shadow-sm">
    <header className={`flex flex-wrap items-center justify-between gap-4 border-b border-[#d7dfd5] py-5 sm:py-6 ${websiteInsetClass}`}>
      <div className="min-w-0">
        <h2 className="text-[1.65rem] font-semibold leading-tight tracking-tight sm:text-3xl">{title}</h2>
        {host && <p className="mt-1 break-words text-sm text-[#4a6254]">{host}</p>}
      </div>
      {controls}
    </header>
    {children}
    <footer className={`flex flex-wrap justify-between gap-x-5 gap-y-1 border-t border-[#d7dfd5] py-3 text-xs text-[#4a6254] ${websiteInsetClass}`}>
      <span>Website reporting by <strong className="font-semibold text-[#243e30]">CG Production House</strong></span>
      {footer}
    </footer>
  </section>
}

export function WebsiteResultHighlights({ children }: { children: ReactNode }) {
  return <dl aria-label="Website highlights" className="grid gap-3 sm:grid-cols-2">{children}</dl>
}

export function WebsiteHighlight({ label, children }: { label: string; children: ReactNode }) {
  return <div className="min-w-0 rounded-lg border-l-2 border-[#387858] bg-[#edf4ea] py-3 pl-4 pr-3">
    <dt className="text-xs font-semibold text-[#3f604f]">{label}</dt>
    <dd className="mt-1 break-words text-sm leading-relaxed text-[#172d24]">{children}</dd>
  </div>
}

export function WebsiteDiscoveryHighlights({ traffic }: { traffic: WebsiteReport['traffic'] }) {
  const { topPage, search } = websiteDiscoveryHighlights(traffic)
  if (!topPage && !search) return null
  return <WebsiteResultHighlights>
    {topPage && <WebsiteHighlight label="Most viewed page">
      <strong>{topPage.label === '/' ? 'Homepage' : topPage.label}</strong> · {formatNumber(topPage.pageviews)} {topPage.pageviews === 1 ? 'view' : 'views'}
    </WebsiteHighlight>}
    {search && <WebsiteHighlight label="Organic search">
      <strong>{formatNumber(search.visitors)}</strong> recorded daily visitor counts from unpaid search
    </WebsiteHighlight>}
  </WebsiteResultHighlights>
}
