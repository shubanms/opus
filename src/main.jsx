import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { db } from './db/db.js';
import { requestPersistence } from './utils/storage.js';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import DbRecovery from './components/DbRecovery.jsx';
import './styles.css';

// There is no server copy, so ask the browser not to evict the data. Never
// prompts and never throws.
requestPersistence();

const root = ReactDOM.createRoot(document.getElementById('root'));

// Open the database first: a failed upgrade shows a way out, not a blank app.
db.open()
  .then(() => {
    root.render(
      <React.StrictMode>
        <ErrorBoundary>
          <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
            <App />
          </BrowserRouter>
        </ErrorBoundary>
      </React.StrictMode>
    );
  })
  .catch((err) => {
    console.error('OpusDB failed to open:', err);
    root.render(<DbRecovery />);
  });
