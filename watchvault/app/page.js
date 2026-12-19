'use client';
import {useMemo} from 'react';
import {useEntries,hiddenCategories} from '@/lib/store';
import {useAuth} from '@/components/AppShell';
import AtlasExperience from '@/components/AtlasExperience';
export default function HomePage(){
 const {entries,profile,loading,error}=useEntries();
 const {user}=useAuth();
 const visible=useMemo(()=>{const hidden=hiddenCategories(profile);return (entries||[]).filter(e=>!hidden.has(e.category))},[entries,profile]);
 return <AtlasExperience entries={visible} profile={profile} accountId={user?.id} loading={loading} error={error}/>;
}

