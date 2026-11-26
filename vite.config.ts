import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

const publicBase = process.env.EUPHORIA_BASE ?? '';
if (publicBase && !publicBase.startsWith('/')) throw new Error('EUPHORIA_BASE must be a public path beginning with /.');

export default defineConfig({
  plugins: [sveltekit({
    preprocess: vitePreprocess(),
    adapter: adapter(),
    paths: { base: publicBase as '' | `/${string}`, relative: false },
    csp: {
      mode: 'auto',
      directives: {
        'default-src': ['none'],
        'script-src': ['self'],
        'style-src': ['self'],
        // Hash of the fixed SSR route announcer style.
        'style-src-attr': ['unsafe-hashes', 'sha256-S8qMpvofolR8Mpjy4kQvEm7m1q8clzU4dfDH0AmvZjo='],
        'img-src': ['self'],
        'font-src': ['self', 'data:'],
        'media-src': ['self'],
        'connect-src': ['self'],
        'base-uri': ['none'],
        'frame-ancestors': ['none'],
        'form-action': ['self']
      }
    }
  })],
  build: {
    sourcemap: false,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [{ name: 'gsap', test: /[/\\]node_modules[/\\]gsap[/\\]/ }]
        }
      }
    }
  }
});
