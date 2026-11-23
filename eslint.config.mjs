import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const config = [
  ...nextVitals,
  ...nextTypescript,
  {ignores:['.next/**','node_modules/**','src/generated/**','public/website-runtime*.js','public/hero-init.js','public/assets/**']},
  {
    files:['public/**/*.{js,mjs}','scripts/**/*.mjs','website/lib/**/*.mjs'],
    rules:{'@typescript-eslint/no-unused-vars':'off','@typescript-eslint/no-require-imports':'off'},
  },
  {
    files:['public/**/*.{js,mjs}'],
    languageOptions:{globals:Object.fromEntries('window document location history sessionStorage navigator console fetch AbortController setTimeout clearTimeout requestAnimationFrame cancelAnimationFrame performance innerWidth innerHeight devicePixelRatio scrollY scrollTo matchMedia IntersectionObserver ResizeObserver URL URLSearchParams HTMLElement HTMLVideoElement Node'.split(' ').map(name=>[name,'readonly']))},
    rules:{'no-undef':'error'},
  },
];

export default config;
