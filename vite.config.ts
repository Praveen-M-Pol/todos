import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import todoFilePlugin from './todoFilePlugin.ts';

export default defineConfig({
  plugins: [react(), todoFilePlugin('todos.json')],
});
