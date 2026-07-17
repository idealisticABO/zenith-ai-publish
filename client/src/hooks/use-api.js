import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';

// Generic list query hook
export function useApiQuery(key, path) {
  return useQuery({
    queryKey: Array.isArray(key) ? key : [key],
    queryFn: () => api(path),
  });
}

// Generic mutation hook with cache invalidation
export function useApiMutation(path, method = 'POST', invalidateKeys = []) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body) => api(path, { method, body }),
    onSuccess: () => {
      invalidateKeys.forEach(key => qc.invalidateQueries({ queryKey: Array.isArray(key) ? key : [key] }));
    },
  });
}

// Hook for tasks list
export function useTasks(favorites = false) {
  return useApiQuery(
    ['tasks', favorites ? 'fav' : 'all'],
    '/tasks?limit=200' + (favorites ? '&favorites=1' : '')
  );
}
