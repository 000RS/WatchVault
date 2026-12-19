'use client';

import { ChapterHeading } from '@/components/EditorialWorkspace';
import Link from 'next/link';
import { useEntries, hiddenCategories } from '@/lib/store';
import { useAuth } from '@/components/AppShell';
import ChronicleTools from '@/components/ChronicleTools';
export default function ChroniclePage(){
  const {entries,profile,loading,error}=useEntries();const {user}=useAuth();
  const hidden=hiddenCategories(profile);
  return <><ChapterHeading><div className="head-text"><h1 className="h-page">Your chronicle</h1><p className="muted">Make the most of everything you collect, discover and remember.</p></div><Link href="/list" className="btn">Open vault</Link></ChapterHeading>{loading?<div className="skeleton" style={{height:240,aspectRatio:'auto'}}/>:error&&!entries?<p className="notice error">{error}</p>:<ChronicleTools entries={(entries||[]).filter(e=>!hidden.has(e.category))} accountId={user?.id}/>}</>;
}

