import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './ui/styles.css';

// Полифил crypto.randomUUID для старых webview
if (!('randomUUID' in crypto)) {
  (crypto as unknown as { randomUUID?: () => string }).randomUUID = () =>
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);