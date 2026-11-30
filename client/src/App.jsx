
import { useEffect } from 'react';
import { Toaster } from 'react-hot-toast';
import AppRouter from './routes/AppRouter';
import { useAuthStore } from './store/authStore';

export default function App() {
  const bootstrap = useAuthStore((state) => state.bootstrap);

  useEffect(() => bootstrap(), [bootstrap]);

  return (
    <>
      <AppRouter />

      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: '#fffaf6',
            color: '#30221c',
            border: '1px solid #e5c6b7',
          },
        }}
      />
    </>
  );
}
