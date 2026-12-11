import { mount } from 'svelte';
import './app.css';
import '@fontsource/allerta-stencil/400.css'; // scritte a stencil sulle scatole (incluso nell'app, funziona anche offline)
import App from './App.svelte';

const app = mount(App, { target: document.getElementById('app')! });

export default app;
