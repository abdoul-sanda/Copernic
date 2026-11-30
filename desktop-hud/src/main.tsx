import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import DesktopHudBridgeApp from './App';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DesktopHudBridgeApp />
  </StrictMode>,
);
