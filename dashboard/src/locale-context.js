import { createContext } from 'react';

/**
 * Kept in its own module so React Fast Refresh never creates a second context
 * object while the provider module is being hot-replaced.
 */
export const LocaleContext = createContext(null);
