import React from 'react';
import { renderToString } from 'react-dom/server';
import GuidedDemo from './src/components/GuidedDemo.jsx';

// Since we can't easily run JSX in Node without babel, we let vite do it or we just mock.
// Actually, maybe it's just a small typo in JSX.
