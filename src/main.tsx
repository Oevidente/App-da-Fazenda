import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  // Catch and silence benign Vite WebSocket/HMR disconnect errors when HMR is disabled by the environment.
  const isBenignViteError = (message: string) => {
    const lowerMessage = message.toLowerCase();
    return (
      lowerMessage.includes('websocket closed') ||
      lowerMessage.includes('failed to connect to websocket') ||
      lowerMessage.includes('websocket connection') ||
      lowerMessage.includes('vite')
    );
  };

  window.addEventListener('unhandledrejection', (event) => {
    const message = event.reason?.message || String(event.reason || '');
    if (isBenignViteError(message)) {
      event.preventDefault();
      event.stopPropagation();
      console.info('[Vite HMR Info] Ignored benign WebSocket error:', message);
    }
  });

  window.addEventListener('error', (event) => {
    const message = event.message || '';
    if (isBenignViteError(message)) {
      event.preventDefault();
      event.stopPropagation();
      console.info('[Vite HMR Info] Ignored benign WebSocket error:', message);
    }
  }, true);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
