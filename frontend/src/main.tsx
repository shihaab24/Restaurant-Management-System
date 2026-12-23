import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router/dom';
import './styles/index.css';
import { router } from './app/router';
import { ApiError } from './lib/api';
import { Toasts } from './ui/toast';

const queries = new QueryClient({
  defaultOptions: {
    queries: {
      // Live updates mark data as old. Coming back to the tab checks again (§18).
      staleTime: 30_000,
      networkMode: 'always', // say that loading failed instead of waiting in silence
      refetchOnWindowFocus: 'always',
      retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500),
    },
    mutations: { networkMode: 'always' },
  },
});
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queries}>
      <RouterProvider router={router} />
      <Toasts />
    </QueryClientProvider>
  </StrictMode>,
);
