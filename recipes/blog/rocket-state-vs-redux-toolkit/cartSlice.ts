// The cart as a Redux Toolkit slice: the same slice is used by the Redux store and by the pod.
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';

export interface CartItem {
  id: string;
  price: number;
}

// #region slice
export const cartSlice = createSlice({
  name: 'cart',
  initialState: { items: [] as CartItem[], total: 0 },
  reducers: {
    added(state, action: PayloadAction<CartItem>) {
      state.items.push(action.payload);
      state.total += action.payload.price;
    },
  },
});

export const { added } = cartSlice.actions;
// #endregion slice
