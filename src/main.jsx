import React from 'react';
import { createRoot } from 'react-dom/client';
import Root from './Root.jsx';
import './style.css';
import { manterAtualizado } from './atualizar.js';
createRoot(document.getElementById('root')).render(<React.StrictMode><Root /></React.StrictMode>);

manterAtualizado();
