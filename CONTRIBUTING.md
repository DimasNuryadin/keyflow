# Keyflow Code Standards

This project is organized to stay easy to read, refactor, and extend stage by stage.

## Folder Structure

```text
src/
├── app/            # Next.js App Router pages, layout, global styles
├── components/     # Reusable UI components grouped by domain
│   ├── layout/     # Header, shell, navigation
│   └── studio/     # Visualizer, piano dock, theme & practice controls
├── i18n/           # Multi-language setup (ID / EN) and typed dictionaries
│   └── dictionaries/
├── lib/            # Pure helper utilities (framework-agnostic)
├── themes/         # Elemental FX presets and theme provider
└── types/          # Shared TypeScript interfaces and domain types
```

## Coding Conventions

1. **Strict TypeScript**: Avoid `any`. Prefer explicit interfaces and `import type` for type-only imports.
2. **Naming**:
   - Files & folders: `kebab-case` (e.g. `theme-selector.tsx`, `app-header.tsx`).
   - React components & types: `PascalCase`.
   - Functions, variables, hooks: `camelCase` (`useTheme`, `useI18n`).
   - Constants: `UPPER_SNAKE_CASE`.
3. **One Responsibility per File**: Keep components focused and extract shared logic into `src/lib/`.
4. **Formatting & Quality Gate**: Run before committing every stage:
   ```bash
   npm run check
   ```
   This runs TypeScript checking, ESLint, and Prettier (with Tailwind class sorting).
5. **Commit Convention**: Use Conventional Commits per milestone:
   - `feat(piano): add 88-key interactive keyboard and QWERTY mapping`
   - `feat(visualizer): add electric plasma and fire shader presets`
   - `chore: ...`, `fix: ...`, `docs: ...`
