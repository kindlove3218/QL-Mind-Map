import { rgb, contrast } from './lines';
export const palettes: Record<string, { name: string; colors: string[] }> = {
 theme: { name: '跟随主题', colors: [] },
 meadow: { name: '林间', colors: ['#478568','#5687a6','#b88a47','#9372a6','#ac6666'] },
 ocean: { name: '海岸', colors: ['#347eac','#458f92','#6676ad','#429575','#937fa8'] },
 sunset: { name: '日落', colors: ['#c47546','#bf657d','#a18145','#9271a6','#65888c'] },
 candy: { name: '缤纷', colors: ['#bd6080','#648ac4','#7e9e50','#b58b3e','#9670b5'] },
 graphite: { name: '石墨', colors: ['#717985','#8a7e73','#6f8682','#80788d'] }
};
export function readableColor(color: string, background: string) {
 const original=rgb(color), bg=rgb(background), end=contrast(bg,[0,0,0])>contrast(bg,[255,255,255])?0:255;
 for(let step=0;step<=20;step++){const c=original.map(n=>Math.round(n+(end-n)*step/20)) as [number,number,number];if(contrast(c,bg)>=3)return '#'+c.map(n=>n.toString(16).padStart(2,'0')).join('');}
 return end?'#ffffff':'#000000';
}
