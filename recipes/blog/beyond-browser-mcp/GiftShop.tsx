import React, { useState } from 'react';
import { MAX_NOTE_LENGTH, useCart } from './giftStore.ts';

// The buggy page: it says "Gift note saved" whether or not the note reached the store.
export function GiftShop() {
  const itemCount = useCart((cart) => cart.items.length);
  const add = useCart((cart) => cart.add);
  const setGiftNote = useCart((cart) => cart.setGiftNote);
  const [draft, setDraft] = useState('Happy launch day!');
  const [message, setMessage] = useState('');

  // #region save
  function saveNote() {
    // The comparison is the wrong way round: only a note that is too long is written
    if (draft.length > MAX_NOTE_LENGTH) setGiftNote(draft);
    setMessage('Gift note saved');
  }
  // #endregion save

  return (
    <main>
      <h1>Orbit Supply</h1>
      <button onClick={() => add('fuel-cell')}>Add fuel cell</button>
      <p>{`Items: ${itemCount}`}</p>
      <label>
        Gift note <input value={draft} onChange={(event) => setDraft(event.target.value)} />
      </label>
      <button onClick={saveNote}>Save gift note</button>
      <p role="status">{message}</p>
    </main>
  );
}
