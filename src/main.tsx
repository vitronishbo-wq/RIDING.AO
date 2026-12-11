import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {initZeroInterventionUpdater} from './utils/autoUpdater';

// Initialize zero-intervention instant cache sync & chunk failure protection
initZeroInterventionUpdater();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
