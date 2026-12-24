/**
 * Module boundaries, from docs/guide.md, section 3 ("Architecture style"). Run with `npm run deps:check`.
 *
 * A module's public entry is `src/modules/<module>/index.ts`: its Nest module, the services it exports and its
 * events. Everything else in a module, its tables and repositories above all, stays inside it.
 *
 * @type {import('dependency-cruiser').IConfiguration}
 */
module.exports = {
  forbidden: [
    {
      name: 'module-through-entry',
      comment:
        "Another module is used only through its public entry, src/modules/<module>/index.ts. Its tables, repositories and use cases stay inside it.",
      severity: 'error',
      // $1 is the importing module's name, so a module's own files stay free to import each other.
      from: { path: '^src/modules/([^/]+)/' },
      to: { path: '^src/modules/', pathNot: '^src/modules/($1/|[^/]+/index\\.ts$)' },
    },
    {
      name: 'app-through-entry',
      comment: 'Code outside the modules uses a module only through its public entry, src/modules/<module>/index.ts.',
      severity: 'error',
      from: { path: '^src/', pathNot: '^src/modules/' },
      to: { path: '^src/modules/', pathNot: '^src/modules/[^/]+/index\\.ts$' },
    },
    {
      name: 'entry-hides-infra',
      comment: "A module's public entry exports nothing from its infra/: its tables and repositories never leave the module.",
      severity: 'error',
      from: { path: '^src/modules/([^/]+)/index\\.ts$' },
      to: { path: '^src/modules/$1/infra/' },
    },
    {
      name: 'no-infra-reexport',
      comment: "No file outside a module's infra/ re-exports from it, so a table can't reach the entry through a second file.",
      severity: 'error',
      // dependency-cruiser labels only `export ... from` as 'export' (type-only ones included), so an import
      // followed by a separate `export { ... }` still gets past this rule.
      from: { path: '^src/modules/([^/]+)/', pathNot: '^src/modules/[^/]+/infra/' },
      to: { path: '^src/modules/$1/infra/', dependencyTypes: ['export'] },
    },
    {
      name: 'shared-below-modules',
      comment: 'src/common and src/infra are shared layers below the modules: they import none of them.',
      severity: 'error',
      from: { path: '^src/(common|infra)/' },
      to: { path: '^src/modules/' },
    },
    {
      name: 'no-migrations-at-boot',
      comment:
        'Migrations run as their own step, npm run db:migrate, as the migration role. Nothing in src/ imports a migrator or drizzle-kit, so neither process can migrate at boot.',
      severity: 'error',
      from: { path: '^src/' },
      to: { path: '^node_modules/(drizzle-kit/|drizzle-orm/migrator|drizzle-orm/[^/]+/migrator)' },
    },
    {
      name: 'no-circular',
      comment: 'No import cycles. Between two modules, one should call the other and get answers back as events.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    // Type-only imports count too: a table's row type is as much a leak as the table.
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.json' },
    skipAnalysisNotInRules: true,
  },
};
