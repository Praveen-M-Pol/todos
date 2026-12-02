import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import todoFilePlugin from './todoFilePlugin.ts';

export default defineConfig({
  // Relative asset paths, so the built app works from any folder,
  // e.g. https://<user>.github.io/todos/ as well as a site's root.
  base: './',
  plugins: [react(), todoFilePlugin('todos.json')],
});
