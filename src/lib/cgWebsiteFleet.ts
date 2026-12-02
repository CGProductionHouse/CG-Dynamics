export interface CgManagedWebsite {
  clientId: string
  canonicalHost: string
}

// Reviewed production presentation identities only. Dynamics UUIDs come from
// exact active client rows. Reporting still requires the guarded Builder/Edge
// identity contract and a published immutable snapshot.
const ACTIVE_DYNAMICS_WEBSITES: readonly CgManagedWebsite[] = [
  { clientId: 'ed7aa1ae-de21-4151-a8f9-54796b234c1f', canonicalHost: 'www.piekgroup.co.za' },
  { clientId: 'd53d8e62-9e6a-4bb9-be3f-554f40942d45', canonicalHost: 'emmanuelfunerals.com' },
  { clientId: 'cdb11a82-339e-4b46-9b09-bde1a23efeaf', canonicalHost: 'www.redoakgroup.co.za' },
  { clientId: 'fd16ebae-a50b-4920-afe0-94c2631f8f06', canonicalHost: 'www.allaroundpvc.co.za' },
  { clientId: 'ec643c75-51f5-4839-829f-3f5b7f48829a', canonicalHost: 'www.ehpbutchery.co.za' },
  { clientId: '8a5b23bc-4e07-4c5f-bb33-4eb62f11cae7', canonicalHost: 'www.gettogethercs.co.za' },
  { clientId: '6b67a2df-e2ab-418b-bcee-03aef5963d37', canonicalHost: 'www.braize.co.za' },
]

export function cgManagedWebsiteForClient(clientId: string | null | undefined): CgManagedWebsite | null {
  if (!clientId) return null
  return ACTIVE_DYNAMICS_WEBSITES.find(website => website.clientId === clientId) ?? null
}

// Maintenance presentation is not reporting activation. JFJ's exact Dynamics
// identity was established by the reviewed 3 October registry receipt; its site
// remains reporting-held. Never match an unbound website by client name.
export function hasCgWebsiteMaintenance(clientId: string | null | undefined): boolean {
  return cgManagedWebsiteForClient(clientId) !== null
    || clientId === 'aece5a86-c962-4234-a1fe-7904c20f03ff'
}
