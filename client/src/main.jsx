import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryProvider } from './providers/query-provider';
import App from './app';
import './index.css';

const root = document.getElementById('root');
if (!root) console.error('No #root element!');
else {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <QueryProvider>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </QueryProvider>
    </React.StrictMode>
  );
  console.log('React mounted');
}
