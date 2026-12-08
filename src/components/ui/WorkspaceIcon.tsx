import calendar from '../../assets/icons/lucide/calendar-days.svg'
import users from '../../assets/icons/lucide/users.svg'
import clock from '../../assets/icons/lucide/clock-3.svg'
import search from '../../assets/icons/lucide/search.svg'
import left from '../../assets/icons/lucide/chevron-left.svg'
import right from '../../assets/icons/lucide/chevron-right.svg'
import plus from '../../assets/icons/lucide/plus.svg'
import list from '../../assets/icons/lucide/list.svg'
import grid from '../../assets/icons/lucide/layout-grid.svg'
import close from '../../assets/icons/lucide/x.svg'
import check from '../../assets/icons/lucide/check.svg'
import pin from '../../assets/icons/lucide/map-pin.svg'
import filters from '../../assets/icons/lucide/sliders-horizontal.svg'
import home from '../../assets/icons/lucide/house.svg'
import work from '../../assets/icons/lucide/briefcase-business.svg'
import content from '../../assets/icons/lucide/clapperboard.svg'
import chart from '../../assets/icons/lucide/chart-no-axes-combined.svg'
import more from '../../assets/icons/lucide/ellipsis.svg'
import collapse from '../../assets/icons/lucide/panel-left-close.svg'
import expand from '../../assets/icons/lucide/panel-left-open.svg'
import signout from '../../assets/icons/lucide/log-out.svg'
import assistant from '../../assets/icons/lucide/sparkles.svg'
import refresh from '../../assets/icons/lucide/refresh-cw.svg'
import bell from '../../assets/icons/lucide/bell.svg'

// Imported upstream Lucide assets, pinned0.468.0. No hand-drawn paths or runtime dependency.
const icons = { calendar, users, clock, search, left, right, plus, list, grid, close, check, pin, filters, home, work, content, chart, more, collapse, expand, signout, assistant, refresh, bell }
export type WorkspaceIconName = keyof typeof icons
export function WorkspaceIcon({ name, className = '' }: { name: WorkspaceIconName; className?: string }) {
  return <span aria-hidden="true" className={`workspace-icon ${className}`} style={{ maskImage: `url("${icons[name]}")`, WebkitMaskImage: `url("${icons[name]}")` }} />
}
