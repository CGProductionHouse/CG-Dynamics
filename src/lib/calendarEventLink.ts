const EVENT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
export function isCalendarEventId(value: string | null | undefined): value is string { return !!value && EVENT_ID.test(value) }
export function calendarEventHref(id: string) { return isCalendarEventId(id) ? `/admin/cg-calendar?event=${encodeURIComponent(id)}` : '/admin/cg-calendar' }
