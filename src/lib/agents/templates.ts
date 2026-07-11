/**
 * @deprecated
 * The hardcoded `SOUL_TEMPLATES` array has been removed. Tutor personalities are
 * now loaded from file-based "Soul" configs (see `@/lib/souls`). The three
 * former templates are auto-seeded as JSON files under `./souls`.
 *
 * This module now only re-exports the canonical types/seeds for any legacy
 * imports. Prefer importing from `@/lib/souls` directly.
 */
export type { SoulConfig as SoulTemplate } from '@/lib/souls';
export { DEFAULT_SOUL_SEEDS as SOUL_TEMPLATE_SEEDS } from '@/lib/souls';
