import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
// Exécuter après le rendu Blender dans REQUIEM_FRAMES. Inkscape, ImageMagick, Jost, DM Mono, Cormorant Garamond.
const D=path.dirname(fileURLToPath(import.meta.url)), base=process.env.REQUIEM_FRAMES||path.join(D,'poses')
const sheet={
Garde:['2,40','En boucle',[],[],[.42,.42,.42,.42,.42,.42,.42,.42],[
['0,00','Garde'],['0,30','Inspiration'],['0,60','Transfert'],['0,87','Appui gauche'],['1,20','Flexion'],['1,53','Appui droit'],['1,90','Expiration'],['2,40','Fin de boucle']]],
Taille:['2,05','3 impacts',[8],[6,7,10],[.42,.51,.61,.364,.49,.35,.5,.54,.33,.32,.5,.42],[
['0,00','Garde'],['0,10','Flexion'],['0,40','Course'],['0,56','Entaille diagonale','I'],
['0,60','Fin du geste'],['0,80','Retour horizontal','II'],['0,97','Pirouette'],['1,15','Lame haute'],
['1,24','Frappe plongeante','III'],['1,40','Maintien au sol'],['1,75','Bond arrière'],['2,05','Retour en garde']]],
Estocade:['2,25','2 impacts',[5],[10],[.42,.41,.42,.42,.36,.33,.33,.355,.53,.6,.47,.42],[
['0,00','Garde'],['0,16','Pas en arrière'],['0,30','Armé bas'],['0,72','Attente'],['0,92','Fente'],['1,02','Estoc','I'],['1,28','Lame plantée'],['1,44','Arrachement','II'],['1,54','Rotation'],['1,70','Impulsion'],['1,93','Bond arrière'],['2,25','Retour en garde']]],
Danse:['3,30','4 impacts',[3,5,7,9],[6,8],[.42,.61,.47,.36,.5,.36,.48,.36,.53,.34,.33,.42],[
['0,00','Garde'],['0,42','Course'],['0,81','Armé haut'],['0,90','Diagonale','I'],['1,08','Transition'],['1,30','Revers','II'],['1,54','Pivot'],['1,70','Taille tournante','III'],['2,11','Suspension'],['2,35','Plongée','IV'],['2,51','Réception'],['3,30','Retour en garde']]],
Contre:['1,45','2 impacts',[7],[8,10],[.42,.5,.6,.38,.35,.46,.39,.35,.49,.42,.43,.42],[
['0,00','Fin de parade'],['0,12','Abaissement'],['0,25','Passage bas'],['0,40','Enroulement'],['0,43','Entaille montante','I'],['0,51','Prolongement'],['0,61','Nouvel appui'],['0,69','Seconde entaille','II'],['0,78','Bras levé'],['0,96','Impulsion'],['1,15','Bond arrière'],['1,45','Retour en garde']]],
Parade:['0,42','1 impact',[0],[],[.39,.42,.44,.44,.44,.38,.35,.42],[
['0,00','Blocage','I'],['0,03','Poignet'],['0,07','Coude'],['0,10','Épaule'],['0,17','Flexion'],['0,23','Poussée'],['0,30','Extension'],['0,42','Retour en garde']]],
Esquive:['0,48','Sans impact',[],[],[.42,.42,.35,.33,.32,.4,.42,.42],[
['0,00','Garde'],['0,05','Départ'],['0,10','Décalage'],['0,14','Retrait du buste'],['0,20','Point bas'],['0,27','Redressement'],['0,37','Reprise d’appui'],['0,48','Retour en garde']]]
}
for(const [title,[duration,summary,main,air,footprints,poses]] of Object.entries(sheet)){
const dir=path.join(base,title)
if (!fs.existsSync(path.join(dir,'pose-'+String(poses.length-1).padStart(2,'0')+'.png')))continue
const W=3656,H=poses.length===8?1894:2684, margin=72, gutter=24, w=860, h=766;
const gold='#ecc388',pale='#fff3db',ink='#101016',muted='#cfc3bc',red='#ff846a'
let buf=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<radialGradient id="cell" cy=".51" r=".72"><stop stop-color="#34313c"/><stop offset="1" stop-color="#191921"/></radialGradient>
<radialGradient id="strike" cy=".49" r=".7"><stop stop-color="#4c3331"/><stop offset="1" stop-color="#241b20"/></radialGradient>
<radialGradient id="final" cy=".49" r=".72"><stop stop-color="#5a2834"/><stop offset="1" stop-color="#27171f"/></radialGradient>
<radialGradient id="shadow"><stop stop-color="#050409" stop-opacity=".85"/><stop offset="1" stop-color="#050409" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="${ink}"/>`
const label=(x,y,t,sz,c,f='Jost',wt=400,anchor='start',sp=0)=>{buf+=`<text x="${x}" y="${y}" fill="${c}" font-family="${f}" font-size="${sz}" font-weight="${wt}" letter-spacing="${sp}" text-anchor="${anchor}">${t}</text>`}
function line(a,b,c,d,stroke,col){buf+=`<path d="M${a} ${b} L${c} ${d}" stroke="${col}" stroke-width="${stroke}" />`}
function rhombus(x,y,d,g){buf+=`<path d="M${x} ${y-d*1.6} l${d} ${d*1.6} -${d} ${d*1.6} -${d} -${d*1.6}z" fill="${g}"/>`}
buf+=`<g transform="translate(137 140)"><path d="M0 -101 C-8 -40 -91 6 0 95 C91 6 8 -40 0 -101 Z" fill="none" stroke="${gold}" stroke-width="4"/><path d="M0 -59 L7 20 H-7 Z M-24 22 L0 18 L24 22 V26 H3 V43 H-3 V26 H-24 Z" fill="${gold}"/>`
rhombus(0,49,5,red);buf+="</g>"
label(243,100,'REQUIEM   /   DUELLISTE',41,gold,'Jost',400,'start',8)
label(234,227,title,148,pale,'Cormorant Garamond',700)
line(920,183,2182,183,2,'#76604b');rhombus(2185,183,7,gold)
label(W-margin,108,'PLANCHE DE POSES     /     PROFIL',39,gold,'Jost',400,'end',6)
label(W-margin,202,duration+' s     ·     30 i/s     ·     '+summary,63,pale,'Jost',400,'end',.4)
poses.forEach(([time,name,hit],i)=>{
 const x=margin+(w+gutter)*(i%4), y=274+(h+gutter)*Math.floor(i/4), c=main.includes(i)?red:gold
 buf+=`<g transform="translate(${x},${y})"><rect width="${w}" height="${h}" fill="url(#${main.includes(i)?'final':hit?'strike':'cell'})"/>`
 let sw=hit?6:1,stroke=hit?c:'#39343c'
 buf+=`<rect x="${sw/2}" y="${sw/2}" width="${w-sw}" height="${h-sw}" stroke="${stroke}" stroke-width="${sw}" fill="none"/>`
 if (hit){
  buf+=`<path d="M0 0 H222 L193 72 H0Z" fill="${c}"/>`
  label(24,49,'COUP '+hit,34,'#1b1118','Jost',700,'start',2)
 }

 const elevated=air.includes(i)
 buf+=`<ellipse cx="${w*footprints[i]}" cy="616" rx="${elevated?186:245}" ry="${elevated?16:24}" fill="url(#shadow)" opacity="${elevated?.4:1}"/>`
 const src='pose-'+String(i).padStart(2,'0')+'.png'
 buf+=`<image x="10" y="21" width="840" height="656.25" xlink:href="${src}"/>`
 line(32,662,w-32,662,1.8,hit?c:'#5b5056')
 label(36,731,time+' s',48,hit?c:pale,'DM Mono',400)
 label(w-36,731,name,47,hit?pale:muted,'Jost',400,'end')
 buf+='</g>'
})
buf+='</svg>'

const svg=path.join(dir,'planche.svg'), png=path.join(dir,'planche.png')
fs.writeFileSync(svg,buf)
execFileSync('inkscape',[svg,'--export-filename='+png])
execFileSync('convert',[png,'-sampling-factor','4:4:4','-quality','95','-strip',path.join(D,title+'.jpg')])
console.log(title)
}
