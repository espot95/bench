import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import 'material-symbols/rounded.css';
// Lo stile "curva pop" della locandina: caratteri INCLUSI nel gioco (offline, Steam).
import '@fontsource/anton/400.css';
import '@fontsource/caveat/600.css';
import '@fontsource/permanent-marker/400.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/800.css';
import '@fontsource/big-shoulders-stencil-display/800';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
