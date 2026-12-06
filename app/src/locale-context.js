import { createContext } from 'react';

/**
 * Kept in its own module so React Fast Refresh never creates a second context
 * object while the provider module is being hot-replaced. Without this, editing
 * `i18n.jsx` can render `App` against a fresh context with no provider.
 */
export const LocaleContext = createContext(null);
