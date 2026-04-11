import { useInfiniteQuery } from '@tanstack/react-query';

type PaginatedResponse<T> = {
  data: T[];
  meta: { nextCursor: string | null };
};

export function usePaginated<T>(
  queryKey: unknown[],
  fetcher: (cursor?: string) => Promise<PaginatedResponse<T>>,
  options?: { enabled?: boolean },
) {
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => fetcher(pageParam as string | undefined),
    getNextPageParam: (lastPage: PaginatedResponse<T>) => lastPage.meta.nextCursor ?? undefined,
    initialPageParam: undefined as string | undefined,
    ...options,
  });
}
