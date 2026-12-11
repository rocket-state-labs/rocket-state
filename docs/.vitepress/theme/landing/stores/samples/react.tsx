// (The site compiles JSX with React's classic runtime, which needs React in scope)
import React from 'react';
// #region snippet
import { useState } from 'rocket-state/adapters/react';

export function AddButton() {
  const [items, setItems] = useState<string[]>([], {
    identify: 'Cart',
  });
  return (
    <button onClick={() => setItems([...items, 'fuel-cell'])}>
      Add ({items.length})
    </button>
  );
}
// #endregion snippet
