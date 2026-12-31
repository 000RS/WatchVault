'use client';
import {useEffect,useState} from 'react';

const KEY='rs:motion';
function read() {
  try {return localStorage.getItem(KEY)!=='off'} catch {return true}
}
function apply(enabled) {
  if(enabled)delete document.documentElement.dataset.rsMotion;
  else document.documentElement.dataset.rsMotion='off';
}
export function MotionInit() {
  useEffect(()=>{
    const sync=()=>apply(read());sync();
    window.addEventListener('storage',sync);
    return()=>window.removeEventListener('storage',sync);
  },[]);
  return null;
}
export default function MotionSetting() {
  const [enabled,setEnabled]=useState(true);
  useEffect(()=>{setEnabled(read())},[]);
  function change(value){
    setEnabled(value);apply(value);
    try{localStorage.setItem(KEY,value?'on':'off')}catch{}
  }
  return <section>
    <h2 className="group-title">Motion</h2>
    <div className="group"><label className="group-row">
      <div><b>Interface motion</b><span className="muted small">Page, dialog and button transitions. Your device’s reduced-motion setting always takes priority.</span></div>
      <span className="toggle"><input type="checkbox" checked={enabled} onChange={e=>change(e.target.checked)} aria-label="Interface motion"/><span/></span>
    </label></div>
  </section>;
}
