// electron/motion.cjs
const presets={
 fade:[{opacity:0},{opacity:1}],
 rise:[{opacity:0,translate:'0 24px'},{opacity:1,translate:'0 0'}],
 slide:[{opacity:0,translate:'-32px 0'},{opacity:1,translate:'0 0'}],
 zoom:[{opacity:0,scale:'.85'},{opacity:1,scale:'1'}],
 pulse:[{scale:'1'},{scale:'1.06'},{scale:'1'}]
};
const easings=['linear','ease','ease-in','ease-out','ease-in-out'];
function validMotion(s){return !!s&&typeof s==='object'&&Object.hasOwn(presets,s.preset)&&Number.isInteger(s.duration)&&s.duration>=100&&s.duration<=10000&&Number.isInteger(s.delay)&&s.delay>=0&&s.delay<=5000&&easings.includes(s.easing)&&typeof s.loop==='boolean';}
function keyframes(s){if(!validMotion(s))throw Error('Invalid motion settings.');return presets[s.preset].map(k=>({...k}));}
function cssMotion(id,s){
 if(!/^studio-motion-[a-f0-9]+-\d+$/.test(id)||!validMotion(s))throw Error('Invalid motion animation.');
 const frames=keyframes(s),body=frames.map((f,i)=>Math.round(i/(frames.length-1)*100)+'%{'+Object.entries(f).map(([k,v])=>k+':'+v).join(';')+'}').join('');
 const selector='[data-studio-motion-id="'+id+'"]';
 return '@keyframes '+id+'{'+body+'}'+selector+'{animation:'+id+' '+s.duration+'ms '+s.easing+' '+s.delay+'ms '+(s.loop?'infinite':'1')+' both;}@media(prefers-reduced-motion:reduce){'+selector+'{animation:none;}}';
}
module.exports={validMotion,keyframes,cssMotion};
