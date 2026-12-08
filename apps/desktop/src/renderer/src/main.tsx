import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { setGlassTempo } from '@/components/liquid-glass';
import { App } from './App';
import './styles/index.css';

setGlassTempo('quick');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
