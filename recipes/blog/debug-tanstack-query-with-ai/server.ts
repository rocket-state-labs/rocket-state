// server.ts: the shop's server, as a function in the app, so every run is the same. It can refuse
// a reservation (sold out), and its read side can answer the first read after a write with the old
// count, as a read replica that has not caught up might.
const wait = (milliseconds: number) => new Promise((done) => setTimeout(done, milliseconds));

export interface ServerOptions {
  soldOut?: boolean;
  readLagsBehindWrite?: boolean;
}

export function makeServer({ soldOut = false, readLagsBehindWrite = false }: ServerOptions = {}) {
  let fuelCells = 12;
  let oldCount = 12;
  let readsOwedOldCount = 0;
  return {
    async getStock(): Promise<{ fuelCells: number }> {
      await wait(150);
      if (readsOwedOldCount > 0) {
        readsOwedOldCount -= 1;
        return { fuelCells: oldCount };
      }
      return { fuelCells };
    },
    async reserve(item: string): Promise<{ item: string; left: number }> {
      await wait(100);
      if (soldOut) throw new Error(`409 ${item} is sold out`);
      oldCount = fuelCells;
      fuelCells -= 1;
      readsOwedOldCount = readLagsBehindWrite ? 1 : 0;
      return { item, left: fuelCells };
    },
  };
}

export type Server = ReturnType<typeof makeServer>;
