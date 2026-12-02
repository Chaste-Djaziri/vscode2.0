import properties from './component-library/editable-properties.json';

type Value=string|number|boolean;
type Spec={key:string;label:string;kind?:string;optional?:boolean};
const byTag:Record<string,Spec[]>=properties;

export default function ComponentProperties({tag,attributes={},dynamic=[],disabled,onChange}:{
 tag:string;attributes?:Record<string,Value>;dynamic?:string[];disabled:boolean;onChange:(key:string,value:Value)=>void;
}){
 const fields=(Object.hasOwn(byTag,tag)?byTag[tag]:[]).filter(field=>!dynamic.includes(field.key)&&(field.optional||attributes[field.key]!=null));
 if(!fields.length)return null;
 return <details className="inspector-section" open>
  <summary>{tag==='video'?'Video properties':'Form properties'}</summary>
  <div className="inspector-fields">
   {fields.map(({key,label,kind})=>{
    const value=attributes[key];
    const embedded=kind==='asset'&&typeof value==='string'&&value.startsWith('data:image/');
    const initial=embedded?'':String(value??'');
    return <label className="studio-field" key={key}>
     <span>{label}</span>
     {typeof value==='boolean'||kind==='boolean'?
      <input className="prop-toggle" type="checkbox" checked={value===true} disabled={disabled} onChange={event=>onChange(key,event.currentTarget.checked)}/>:
      <input type={kind==='rows'?'number':'text'} min={kind==='rows'?1:undefined} max={kind==='rows'?40:undefined} defaultValue={initial} disabled={disabled}
       placeholder={embedded?'Embedded artwork':kind==='asset'?(key==='poster'?'/images/poster.webp':'/videos/example.mp4'):undefined}
       onBlur={event=>{const next=event.currentTarget.value;if(next!==initial)onChange(key,next);}}
       onKeyDown={event=>{if(event.key==='Enter')event.currentTarget.blur();if(event.key==='Escape'){event.currentTarget.value=initial;event.currentTarget.blur();}}}/>}
    </label>;
   })}
   {tag==='video'&&<small>Use an HTTP(S) URL or a project public path. A starter poster can stay in place until you replace it.</small>}
  </div>
 </details>;
}
