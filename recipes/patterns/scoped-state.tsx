/**
 * State that belongs to one part of the tree.
 *
 * The gap it fills: a pod in a module is one value for the whole app. A Jotai
 * `<Provider>`, a `<RecoilRoot>` or a React Context provider gives every subtree its
 * own copy, which suits a widget that appears twice on a page, a wizard, or a test
 * that must not see another test's state.
 *
 * `usePod()` covers state owned by one component. For state shared by a subtree, put
 * pods in a context: the context carries the pods (which never change), so providing
 * them re-renders nothing, and reading stays as fine-grained as ever.
 */
import { createContext, useContext, useState, type ReactNode } from 'react';

// #region snippet
/** `create` builds the pods of one scope; each `<Provider>` calls it once. */
export function createScope<Pods>(create: () => Pods, name = 'scope') {
  const ScopeContext = createContext<Pods | undefined>(undefined);

  function Provider({ children }: { children: ReactNode }) {
    // `useState` with a function: built once per provider, kept for its lifetime
    const [pods] = useState(create);
    return <ScopeContext.Provider value={pods}>{children}</ScopeContext.Provider>;
  }

  function useScope(): Pods {
    const pods = useContext(ScopeContext);
    if (pods === undefined) {
      throw new Error(`use${name}() was called outside its <Provider>`);
    }
    return pods;
  }

  return { Provider, useScope };
}
// #endregion snippet
