import { useInfiniteQuery } from '@tanstack/react-query';

type PaginatedResponse<T> = {
  data: T[];
  meta: { nextCursor: string | null };
};

export function usePaginated<T>(
  queryKey: unknown[],
  fetcher: (cursor?: string) => Promise<PaginatedResponse<T>>,
  options?: {
    enabled?: boolean;
    refetchInterval?:
      | number
      | false
      | ((query: {
          state: { data?: { pages: PaginatedResponse<T>[] } };
        }) => number | false | undefined);
  },
) {
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetcher(pageParam as string | undefined),
    getNextPageParam: (lastPage: PaginatedResponse<T>) => lastPage.meta.nextCursor ?? undefined,
    initialPageParam: undefined as string | undefined,
    enabled: options?.enabled,
    refetchInterval: options?.refetchInterval as
      | number
      | false
      | undefined
      | ((q: unknown) => number | false | undefined),
  });
}
