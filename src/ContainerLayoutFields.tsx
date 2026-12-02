import type {ReactNode} from 'react';

type Field=(label:string,key:string,options?:string[])=>ReactNode;

export default function ContainerLayoutFields({field,sizeField}:{
 field:Field;sizeField:(label:string,key:'width'|'height')=>ReactNode;
}){
 return <div className="property-grid">
  {field('Direction','flexDirection',['row','column','row-reverse','column-reverse'])}
  {field('Cross-axis alignment','alignItems',['start','center','end','stretch','baseline','flex-start','flex-end'])}
  {sizeField('Width','width')}
  {sizeField('Height','height')}
  {field('Gap','gap')}
  {field('Content distribution','justifyContent',['start','center','end','space-between','space-around','space-evenly','flex-start','flex-end'])}
  {field('Position','position',['static','relative','absolute','fixed','sticky'])}
  {field('Columns','gridTemplateColumns')}
  {field('X offset','left')}
  {field('Y offset','top')}
  {field('Wrap','flexWrap',['nowrap','wrap','wrap-reverse'])}
  {field('Row gap','rowGap')}
  {field('Column gap','columnGap')}
  {field('Rows','gridTemplateRows')}
  {field('Grid area','gridArea')}
 </div>;
}
