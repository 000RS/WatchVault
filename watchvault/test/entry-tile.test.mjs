import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import * as categories from '../lib/categories.js';
import * as animeIdentity from '../lib/animeIdentity.mjs';

const require=createRequire(import.meta.url);
const {transformSync}=require('next/dist/compiled/babel/core');
const bundle=require('next/dist/compiled/babel/bundle');
const Empty=()=>null;

// Compile real JSX using Next's existing compiler. Keep the real saved-title
// card, poster and progress helpers; stub only unrelated network/UI imports.
function loadComponent(relative, imports) {
  const filename=new URL(relative,import.meta.url);
  const {code}=transformSync(readFileSync(filename,'utf8'),{
    filename:filename.pathname,babelrc:false,configFile:false,
    presets:[[bundle.presetReact().default,{runtime:'automatic'}]],
    plugins:[bundle.pluginTransformModulesCommonjs().default]
  });
  const mod={exports:{}};
  const getImport=name=>Object.hasOwn(imports,name)?imports[name]:
    name==='react'||name.startsWith('react/')?require(name):{};
  new Function('require','module','exports',code)(getImport,mod,mod.exports);
  return mod.exports;
}
const Poster=loadComponent('../components/Poster.js',{}).default;
const {EntryTile}=loadComponent('../components/Tiles.js',{
  './Poster':{__esModule:true,default:Poster},
  './Sheet':{__esModule:true,default:Empty},
  './EntryEditor':{__esModule:true,default:Empty},
  './Shelf':{__esModule:true,default:Empty},
  './Icons':{Icon:{Check:Empty,More:Empty}},
  '@/lib/categories':categories,
  '@/lib/animeIdentity.mjs':animeIdentity,
  './tilt':{tilt:{}}
});
const entry={id:'saved-1',source:'tmdb',source_id:'42',media_type:'tv',category:'anime',title:'Fixture Anime',year:2024,status:'watching',total_episodes:24,episodes_watched:6,current_season:1,current_episode:6,season_episode_counts:[12,12],rating:8,origin_country:'JP'};
const render=props=>renderToStaticMarkup(React.createElement(EntryTile,{entry,...props}));

test('saved title cards render for My Vault and Home without an undefined catalogue title',()=>{
  assert.match(render({}),/Fixture Anime/);
  assert.match(render({}),/Watching/);
  assert.match(render({entry:{...entry,media_type:'movie',category:'movies',status:'completed'}}),/Watched/);
  assert.match(render({entry:{...entry,media_type:'book',category:'books',status:'plan'}}),/Fixture Anime/);
});
test('grouped seasons render and can be selected without losing their records',()=>{
  const members=[entry,{...entry,id:'season-2',source:'anilist',source_id:'43',title:'Fixture Anime Season 2'}];
  assert.match(render({members}),/2 saved season records/);
  assert.match(render({members,selecting:true,selected:true}),/aria-pressed="true"/);
});
