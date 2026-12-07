// Reuse the existing bounded workspace adapters, but render the real shared UI.
// This changes test presentation only. No auth session or production data is used.
const shared = {
  PageContainer: '/src/components/layout/PageShell.tsx',
  PageHeader: '/src/components/layout/PageShell.tsx',
  Section: '/src/components/layout/PageShell.tsx',
  Toolbar: '/src/components/layout/PageShell.tsx',
  PremiumCard: '/src/components/ui/PremiumCard.tsx',
  PremiumCardHeader: '/src/components/ui/PremiumCard.tsx',
  ActionButton: '/src/components/ui/Buttons.tsx',
  IconButton: '/src/components/ui/Buttons.tsx',
  EmptyState: '/src/components/ui/States.tsx',
  LoadingState: '/src/components/ui/States.tsx',
  Pill: '/src/components/ui/Badges.tsx',
  StatusBadge: '/src/components/ui/Badges.tsx',
  SourceBadge: '/src/components/ui/Badges.tsx',
  ClientLogo: '/src/components/ClientLogo.tsx',
  ActionSheet: '/src/components/ui/ActionSheet.tsx',
}

export function staffWorkspaceVisual(fixture, { authData } = {}) {
  return {
    ...fixture,
    async transform(code, id, ...args) {
      if (authData && id.replaceAll('\\', '/').endsWith('/contexts/AuthContext.tsx')) {
        return `export { useAuth } from '${authData}'`
      }
      return fixture.transform?.call(this, code, id, ...args)
    },
    async load(id, ...args) {
      let code = await fixture.load?.call(this, id, ...args)
      if (typeof code !== 'string' || !id.startsWith('\0virtual:')) return code
      if (/export const /.test(code) && !code.includes('createRoot(')) {
        for (const [name, module] of Object.entries(shared)) {
          const declaration = new RegExp(`^[ \\t]*export const ${name}\\s*=.*$`, 'm')
          code = code.replace(declaration, '')
          if (!new RegExp(`export[^{\\n]*\\{[^}]*\\b${name}\\b`).test(code)) {
            code += `\nexport { ${name} } from '${module}';`
          }
        }
      }
      if (code.includes('createRoot(') && code.includes('getElementById(')) {
        code = `import '/src/styles/staff-workspace.css';\n` + code
        code += `\nconst surface=document.getElementById('root');surface.setAttribute('data-staff-shell','');surface.style.minHeight='100vh';`
        code += `\nconst notice=document.createElement('p');notice.textContent='CG Dynamics · Design preview · Sample data';notice.style.cssText='margin:0;padding:12px 24px;background:#080e10;border-bottom:1px solid #ffffff14;color:#9eafb6;font:12px/1.5 system-ui';surface.before(notice);`
      }
      return code
    },
  }
}
