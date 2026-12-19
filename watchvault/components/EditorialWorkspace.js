'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {AppearanceSwitch} from './Appearance';

const GROUPS={
 library:{name:'Collection',href:'/?view=collection',links:[['/list','All titles'],['/lists','Custom lists'],['/top','Rankings'],['/add','Add titles'],['/import','Import & export'],['/doctor','Quality check']]},
 discovery:{name:'Discover',href:'/?view=discover',links:[['/explore','Catalogue'],['/swipe','Swipe'],['/tonight','Tonight'],['/fingerprint','Story finder'],['/services','Streaming services']]},
 journal:{name:'Journal',href:'/?view=journal',links:[['/diary','Diary'],['/activity','Activity'],['/calendar','Release radar']]},
 insights:{name:'Your portrait',href:'/?view=portrait',links:[['/stats','Statistics'],['/taste','Taste DNA'],['/chronicle','Chronicle'],['/wrapped','Wrapped']]},
 social:{name:'Together',href:'/?view=portrait',links:[['/friends','Friends'],['/blends','Shared lists'],['/together','Watch together']]},
 account:{name:'Account',href:'/?view=portrait',links:[['/settings','Settings'],['/feedback','Feedback'],['/more','Your tools']]},
 feature:{name:'Details',href:'/?view=discover',links:[['/explore','Explore catalogue'],['/list','My collection']]},
 home:{name:'Your archive',href:'/',links:[['/','Screening room'],['/classic-home','Custom home']]}
};
export const ROUTES={
 'activity':['journal','timeline'],'add':['library','creation'],'admin':['account','inbox'],'blends':['social','clubs'],'calendar':['journal','timeline'],'chronicle':['insights','tools'],'classic-home':['home','magazine'],'collection':['feature','feature'],'diary':['journal','timeline'],'doctor':['library','diagnostics'],'explore':['discovery','catalogue'],'feedback':['account','inbox'],'fingerprint':['discovery','analysis'],'friends':['social','people'],'import':['library','creation'],'list':['library','collection'],'lists':['library','collection'],'more':['account','directory'],'perfect':['discovery','catalogue'],'person':['feature','feature'],'search':['discovery','catalogue'],'services':['discovery','services'],'settings':['account','settings'],'stats':['insights','analysis'],'studio':['feature','feature'],'swipe':['discovery','swipe'],'taste':['insights','analysis'],'title':['feature','feature'],'together':['social','clubs'],'tonight':['discovery','decision'],'top':['library','rankings'],'u':['insights','profile'],'wrapped':['insights','wrapped']
};
export function ChapterHeading({children,className='',...props}){
 return <header {...props} className={'page-head a9-chapter-heading '+className}>{children}</header>;
}
export function EditorialFeature({children,className='',...props}){
 return <section {...props} className={'a9-editorial-feature '+className}>{children}</section>;
}
export function ChapterWorkspace({children,theme,appearanceControls=true,admin=false}){
 const path=usePathname();const key=path.split('/')[1]||'classic-home';const [group,layout]=ROUTES[key]||['account','directory'];
 const section=GROUPS[group];const links=admin&&group==='account'?[...section.links,['/admin/feedback','Feedback inbox']]:section.links;
 return <main className="a9-workspace" data-route={key} data-layout={layout} data-group={group}>
  <div className="a9-workspace-nav"><Link className="a9-crumb" href={section.href}>← {section.name}</Link><nav aria-label={section.name+' pages'}>{links.map(([href,label])=><Link key={href} href={href} aria-current={path===href||(href!=='/'&&path.startsWith(href+'/'))?'page':undefined}>{label}</Link>)}</nav>{appearanceControls&&theme}</div>
  <div className="a9-page-body page-enter" key={path}>{children}</div>
 </main>;
}
