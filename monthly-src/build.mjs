// 쓰는 법: cd monthly-src && npm i && node build.mjs  →  ../monthly/ 에 완성본
import {build} from 'esbuild';import fs from 'fs';import path from 'path';import {createHash} from 'crypto';
const O='../monthly/';fs.mkdirSync(O+'fonts',{recursive:true});
await build({entryPoints:['app.js'],bundle:true,minify:true,format:'iife',target:'es2020',outfile:O+'app.js',legalComments:'none'});
const V=createHash('md5').update(fs.readFileSync(O+'app.js')).update(fs.readFileSync('style.css')).digest('hex').slice(0,8);
for(const [a,b] of [['template.html','index.html'],['privacy.html','privacy.html']])fs.writeFileSync(O+b,fs.readFileSync(a,'utf8').replaceAll('__V__',V));
fs.copyFileSync('style.css',O+'style.css');
const pkg=path.dirname(fs.realpathSync('node_modules/@fontsource/nanum-pen-script/package.json'));
let css=fs.readFileSync(pkg+'/400.css','utf8').replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g,'');
for(const f of new Set([...css.matchAll(/url\(\.?\/?files\/([^)]+\.woff2)\)/g)].map(m=>m[1])))fs.copyFileSync(`${pkg}/files/${f}`,O+'fonts/'+f);
fs.writeFileSync(O+'fonts.css',css.replace(/format\(woff2\)/g,'format("woff2")').replace(/url\(\.?\/?files\//g,'url(fonts/'));fs.copyFileSync(pkg+'/LICENSE',O+'fonts/LICENSE');
for(const f of fs.readdirSync('static'))fs.copyFileSync('static/'+f,O+f);
console.log('v',V,fs.statSync(O+'app.js').size);
