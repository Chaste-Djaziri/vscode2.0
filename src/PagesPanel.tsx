// src/PagesPanel.tsx
import {useEffect,useState} from 'react';
import {ArrowDown,ArrowLeft,ArrowRight,ChevronDown,ChevronRight,FilePlus2,Files,LayoutTemplate,Plus,Pencil,RefreshCw} from 'lucide-react';

export type PageSection={id:string;label:string;direction:'down'|'left'|'right'};
export type WebsitePage={file:string;route:string;label:string;sections:PageSection[]};
export type PageCatalog={router:string|null;pages:WebsitePage[]};
type Props={catalog:PageCatalog|null;loading:boolean;error:string;activeFile:string;selectedSection?:string;busy:boolean;canEdit:boolean;onReload:()=>void;onOpen:(page:WebsitePage,section?:string)=>Promise<boolean>;onCreate:(route:string)=>Promise<boolean>;onAdd:(name:string,direction:PageSection['direction'])=>Promise<boolean>;onRename:(id:string,name:string)=>Promise<boolean>};
const icons={down:ArrowDown,left:ArrowLeft,right:ArrowRight};
const routeFrom=(value:string)=>'/'+value.trim().replace(/^\/+|\/+$/g,'').split('/').map(part=>part.trim().toLowerCase().replace(/\s+/g,'-')).join('/');
const validRoute=(route:string)=>/^\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*$/.test(route);
type Form={kind:'page'|'section'|'rename';id?:string;value:string;direction:PageSection['direction']};
export default function PagesPanel({catalog,loading,error,activeFile,selectedSection,busy,canEdit,onReload,onOpen,onCreate,onAdd,onRename}:Props){
 const [closed,setClosed]=useState<Set<string>>(new Set());
 const [form,setForm]=useState<Form|null>(null),[submitting,setSubmitting]=useState(false);
 const pages=catalog?.pages??[];
 useEffect(()=>{setClosed(old=>{const next=new Set(old);next.delete(activeFile);return next;});setForm(null);},[activeFile]);
 const active=pages.find(page=>page.file===activeFile);
 const disabled=busy||submitting;
 const route=form?.kind==='page'?routeFrom(form.value):'';
 const duplicate=pages.some(p=>p.route===route);
 const valid=!!form&&!!form.value.trim()&&(form.kind==='page'?validRoute(route)&&!duplicate:form.value.trim().length<=80);
 function toggle(file:string){setClosed(old=>{const next=new Set(old);if(next.has(file))next.delete(file);else next.add(file);return next;});}
 async function submit(e:React.FormEvent){e.preventDefault();if(!form||!valid||disabled)return;setSubmitting(true);try{const ok=form.kind==='page'?await onCreate(route):form.kind==='section'?await onAdd(form.value.trim(),form.direction):await onRename(form.id!,form.value.trim());if(ok)setForm(null);}finally{setSubmitting(false);}}
 return <section className="pages-panel" aria-label="Website pages">
  <header className="layers-heading"><span>Pages <small className="pages-count">{pages.length}</small></span><div><button title="Refresh pages" disabled={loading||disabled} onClick={onReload}><RefreshCw size={13}/></button><button title="New page" disabled={!catalog?.router||disabled} onClick={()=>setForm({kind:'page',value:'',direction:'down'})}><FilePlus2 size={15}/></button></div></header>
  {form&&<form className="pages-form" onSubmit={submit}>
   <label>{form.kind==='page'?'New page':form.kind==='section'?'New section':'Rename section'}<input autoFocus aria-label={form.kind==='page'?'Page name or path':'Section name'} placeholder={form.kind==='page'?'About us':'Section name'} value={form.value} maxLength={form.kind==='page'?160:80} disabled={disabled} onChange={e=>setForm({...form,value:e.target.value})} onKeyDown={e=>{if(e.key==='Escape')setForm(null);}}/></label>
   {form.kind==='page'&&<small>{duplicate?'This route already exists.':form.value.trim()?'Route: '+route:'Creates a real page in your project.'}</small>}
   {form.kind==='section'&&<label>Continue direction<select aria-label="Section direction" value={form.direction} disabled={disabled} onChange={e=>setForm({...form,direction:e.target.value as PageSection['direction']})}><option value="down">Below</option><option value="right">Right</option><option value="left">Left</option></select></label>}
   <div className="pages-form-actions"><button type="button" disabled={submitting} onClick={()=>setForm(null)}>Cancel</button><button type="submit" disabled={!valid||disabled}>{form.kind==='rename'?'Save name':'Create '+form.kind}</button></div>
  </form>}
  {error&&<p className="pages-error" role="alert">{error}</p>}
  {loading&&!catalog&&<p className="layer-empty">Reading website routes…</p>}
  <div className="pages-tree" role="tree" aria-label="Pages and sections">
   {pages.map(page=>{const isActive=page.file===activeFile,open=!closed.has(page.file);return <div key={page.file} role="none">
    <div role="treeitem" aria-expanded={open} aria-selected={isActive&&!selectedSection} className={'pages-row pages-page-row'+(isActive?' pages-current':'')}>
     <button title={open?'Collapse '+page.label:'Expand '+page.label} className="pages-chevron" onClick={()=>toggle(page.file)}>{open?<ChevronDown size={13}/>:<ChevronRight size={13}/>}</button>
     <button className="pages-name" title={'Open page '+page.route} disabled={disabled} onClick={()=>void onOpen(page)}><Files size={15}/><span><strong>{page.label}</strong><small>{page.route}</small></span></button>
     {isActive&&<button className="pages-action" title="Add section to page" disabled={!canEdit||disabled} onClick={()=>setForm({kind:'section',value:'Section '+(page.sections.length+1),direction:'down'})}><Plus size={15}/></button>}
    </div>
    {open&&<div role="group" className="pages-children">{page.sections.map((section,i)=>{const Direction=icons[section.direction];return <div key={section.id} role="treeitem" aria-selected={isActive&&selectedSection===section.id} className={'pages-row pages-section-row'+(isActive&&selectedSection===section.id?' pages-selected':'')}>
     <button className="pages-name" title={'Open section '+section.label} disabled={disabled} onClick={()=>void onOpen(page,section.id)}>{i===0?<LayoutTemplate size={14}/>:<Direction size={14}/>}<span>{section.label}</span></button>
     {isActive&&<button className="pages-action" title={'Rename section '+section.label} disabled={!canEdit||disabled} onClick={()=>setForm({kind:'rename',id:section.id,value:section.label,direction:section.direction})}><Pencil size={12}/></button>}
    </div>;})}{!page.sections.length&&<p className="pages-note">No editable section detected.</p>}</div>}
   </div>;})}
   {!loading&&!pages.length&&<p className="layer-empty">No supported static pages found.</p>}
  </div>
  <footer className="pages-footer">{catalog?.router?<span>File-based routes · {catalog.router}</span>:<span>New routes require a Next.js project.</span>}{active&&!canEdit&&<small>Open the live Design canvas to edit sections.</small>}</footer>
 </section>;
}
