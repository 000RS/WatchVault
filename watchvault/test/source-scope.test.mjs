import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
const require = createRequire(import.meta.url);
// Use the JSX-aware Babel parser already bundled with the locked Next.js dependency.
const {parseSync, traverse} = require('next/dist/compiled/babel/core');
const root = new URL('../', import.meta.url);
const globals = new Set([...Object.getOwnPropertyNames(globalThis), ...(
  'window document navigator localStorage sessionStorage indexedDB location history self screen performance ' +
  'requestAnimationFrame cancelAnimationFrame requestIdleCallback cancelIdleCallback matchMedia getComputedStyle ' +
  'ResizeObserver IntersectionObserver MutationObserver HTMLElement HTMLInputElement HTMLCanvasElement Element Node SVGElement ' +
  'KeyboardEvent MouseEvent TouchEvent Event CustomEvent File FileReader Blob URL URLSearchParams Image Audio alert confirm prompt ' +
  'atob btoa caches clients registration ServiceWorkerGlobalScope importScripts crypto global require module exports Buffer process ' +
  '__dirname __filename fetch setTimeout clearTimeout setInterval clearInterval BroadcastChannel DOMParser XMLSerializer TextDecoder ' +
  'TextEncoder FormData AbortController AbortSignal CSS ImageData WebSocket Headers Request Response Notification PushManager ' +
  'structuredClone visualViewport CSSStyleSheet'
).split(/\s+/)]);
function walk(dir) {
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e => {
    const file = path.join(dir,e.name);
    return e.isDirectory() ? walk(file) : /\.(?:m?js|cjs)$/.test(e.name) ? [file] : [];
  });
}
test('all app, shared components, library and service worker references are in scope', () => {
  const errors = [];
  const files = ['app','components','lib','public'].flatMap(dir => walk(new URL(dir+'/', root).pathname));
  for (const file of files) {
    const ast = parseSync(fs.readFileSync(file,'utf8'),{
      filename:file, sourceType:'unambiguous', configFile:false, babelrc:false, parserOpts:{plugins:['jsx']}
    });
    function check(p,name) {
      if (!globals.has(name) && !p.scope.hasBinding(name)) {
        errors.push(`${path.relative(root.pathname,file)}:${p.node.loc.start.line}: ${name} is not defined`);
      }
    }
    traverse(ast, {
      ReferencedIdentifier(p) {if (p.node.type === 'Identifier') check(p,p.node.name);},
      JSXOpeningElement(p) {
        let name=p.node.name;
        while(name.type==='JSXMemberExpression') name=name.object;
        if(name.type==='JSXIdentifier' && /^[A-Z]/.test(name.name)) check(p,name.name);
      }
    });
  }
  assert.equal(errors.length,0,errors.join('\n'));
});
