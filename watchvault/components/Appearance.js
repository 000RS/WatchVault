'use client';

import {createContext,useContext,useEffect,useState} from 'react';

const AppearanceContext=createContext({mode:'immersive',setMode:()=>{}});
const KEY='rs:appearance:v9';
export function AppearanceProvider({children}){
  const [mode,setModeState]=useState('immersive');
  useEffect(()=>{
    try {const value=localStorage.getItem(KEY);if(value==='basic'||value==='immersive')setModeState(value)}catch{}
    const sync=e=>{if(e.key===KEY&&(e.newValue==='basic'||e.newValue==='immersive'))setModeState(e.newValue)};
    window.addEventListener('storage',sync);
    return()=>window.removeEventListener('storage',sync);
  },[]);
  useEffect(()=>{document.documentElement.dataset.rsMode=mode},[mode]);
  function setMode(value){if(!['immersive','basic'].includes(value))return;setModeState(value);try{localStorage.setItem(KEY,value)}catch{}}
  return <AppearanceContext.Provider value={{mode,setMode}}>{children}</AppearanceContext.Provider>;
}
export const useAppearance=()=>useContext(AppearanceContext);
export function AppearanceSwitch({large=false}){
  const {mode,setMode}=useAppearance();
  return <div className={'a9-mode-switch'+(large?' large':'')} role="group" aria-label="Appearance mode">
    {large&&<span>Appearance</span>}
    <button type="button" aria-pressed={mode==='immersive'} onClick={()=>setMode('immersive')} title="Immersive edition"><span aria-hidden="true">◈</span><span>Immersive</span></button>
    <button type="button" aria-pressed={mode==='basic'} onClick={()=>setMode('basic')} title="Essential edition"><span aria-hidden="true">≡</span><span>Essential</span></button>
  </div>
}
