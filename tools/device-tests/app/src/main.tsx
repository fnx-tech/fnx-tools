import './styles/main.css';
import { dismissPageLoaderWhenReady } from '@fenix/ui/page-loader-dismiss';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { PAGE_LOADER_ID } from './app/pageLoaderId';
import { reloadOnStalePage } from './app/reloadOnStalePage';

reloadOnStalePage();

const root = document.getElementById('root');
if (!root) throw new Error('The page has no #root element.');

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

dismissPageLoaderWhenReady(document, PAGE_LOADER_ID);
