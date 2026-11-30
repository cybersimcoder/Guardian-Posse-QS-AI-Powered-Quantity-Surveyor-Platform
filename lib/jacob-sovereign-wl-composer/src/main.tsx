import { createRoot } from 'react-dom/client';

import App from './App';
import { ErrorBoundary } from '@/components/error-boundary';
import { AppearanceProvider } from '@/components/layout/appearance';

import './index.css';
import '../../../lib/brand-tokens/src/forest-chrome.css';

createRoot(document.getElementById('root')!, {
  // Keeps caught errors off reportError(), which would raise the dev overlay.
  onCaughtError: (error, errorInfo) => {
    console.error(error, errorInfo.componentStack);
  },
}).render(
  <AppearanceProvider>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </AppearanceProvider>,
);
