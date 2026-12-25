import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/im-fell-english/latin-400.css';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './ui/style.css';
import './ui/ui.css';

createRoot(document.getElementById('root')!).render(<App />);
