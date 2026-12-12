// #region file
// shop-app-fixed.mjs: a product list that loads from a server, and a "screen" that prints what it shows.
// #region session
import { configureStore, createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { rocketStateMcp } from 'rocket-state/adapters';
import { reduxReporter } from 'rocket-state/adapters/redux';

if (process.env.NODE_ENV !== 'production') {
  rocketStateMcp.enable({
    name: 'Orbit Supply',
    port: Number(process.env.ROCKET_STATE_PORT ?? 7717),
  });
}
// #endregion session

// Stand-in for `fetch('/api/products')`. In a real app the answer lives on a server the agent
// does not read; here SERVER_ANSWER picks one of two answers it could give.
const serverAnswers = {
  empty: [],
  renamed: [
    { id: 'fuel-cell', name: 'Fuel cell', in_stock: true },
    { id: 'antenna', name: 'Antenna', in_stock: true },
    { id: 'helmet', name: 'Helmet', in_stock: false },
  ],
};
const fetchProducts = async () => {
  await new Promise((resolve) => setTimeout(resolve, 300));
  return serverAnswers[process.env.SERVER_ANSWER ?? 'empty'];
};

// #region store
export const loadProducts = createAsyncThunk('products/load', fetchProducts);

const products = createSlice({
  name: 'products',
  initialState: { list: /** @type {Array<{ name: string }>} */ ([]), loading: false },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(loadProducts.pending, (state) => {
        state.loading = true;
      })
      // #region reducer
      .addCase(loadProducts.fulfilled, (state, action) => {
        state.list = action.payload.filter((product) => product.in_stock);
        state.loading = false;
      });
    // #endregion reducer
  },
});

export const store = configureStore({
  reducer: { products: products.reducer },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware().concat(reduxReporter({ identify: 'Shop' })),
});
// #endregion store

// The screen: "Loading", the names of the products, or "No products found".
const screen = () => {
  const { list, loading } = store.getState().products;
  if (loading) return 'Loading...';
  return list.length > 0 ? list.map((product) => product.name).join(', ') : 'No products found';
};
store.subscribe(() => console.log(`screen: ${screen()}`));
console.log(`screen: ${screen()}`);

store.dispatch(loadProducts());
// #endregion file
