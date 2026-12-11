import { describe, it, expectTypeOf } from 'vitest';
import type {
  Mutation,
  Query,
  QueryCache,
  QueryClient as CoreQueryClient,
} from '@tanstack/query-core';
import type { QueryClient as ReactQueryClient } from '@tanstack/react-query';
import {
  reportQueryClient,
  type ReportQueryClientOptions,
  type TanStackMutation,
  type TanStackQuery,
  type TanStackQueryClient,
} from '../src/adapters/tanstack-query';

/**
 * The real objects of TanStack Query 5 fit the adapter's structural types, with no cast.
 * Nothing is called here, only typed, so this file loads on every release.
 */

describe('the types of reportQueryClient', () => {
  it('takes the `QueryClient` of `@tanstack/query-core` and the one a binding re-exports', () => {
    expectTypeOf<CoreQueryClient>().toExtend<TanStackQueryClient>();
    expectTypeOf<ReactQueryClient>().toExtend<TanStackQueryClient>();
    expectTypeOf(reportQueryClient).returns.toEqualTypeOf<() => void>();
  });

  it('hands the predicates and `serializeData` the library’s own queries and mutations', () => {
    expectTypeOf<Query>().toExtend<TanStackQuery>();
    expectTypeOf<Query<string[], Error, string[], ['todos', number]>>().toExtend<TanStackQuery>();
    expectTypeOf<Mutation<{ id: number }, Error, string, unknown>>().toExtend<TanStackMutation>();
    expectTypeOf<ReturnType<QueryCache['getAll']>[number]>().toExtend<TanStackQuery>();
  });

  it('asks for a label, and takes every option as `undefined`', () => {
    expectTypeOf<{}>().not.toExtend<ReportQueryClientOptions>();
    expectTypeOf<{
      identify: 'Queries';
      shouldReportQuery: undefined;
      shouldReportMutation: undefined;
      serializeData: undefined;
      trackCalls: undefined;
    }>().toExtend<ReportQueryClientOptions>();
  });
});
