import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import EventInformation from '../components/detail/EventInformation.jsx';

const modalSrc = fs.readFileSync(new URL('../components/modals/EventDetailModal.jsx', import.meta.url), 'utf8');
const T = { text:'#18181B', sub:'#71717A', bg:'#F4F4F5', white:'#FFFFFF', border:'#E4E4E7', dark:false };
const darkT = { ...T, text:'#FAFAFA', sub:'#A1A1AA', bg:'#18181B', white:'#27272A', border:'#3F3F46', dark:true };
const y = new Date().getFullYear();
const ev = { date:`${y}-12-31`, venue_name:'Malecón', venue_address:'Puerto Vallarta', description:'Fiesta.', price_type:'free', price:0 };
const render=(e=ev,t=T)=>renderToStaticMarkup(<EventInformation event={e} T={t} onShare={()=>{}} />);

describe('ajustes ficha evento paquete',()=>{
 it('fecha natural sin año este año y sin hora por confirmar',()=>{
  const html=render();
  expect(html).toContain('31 de diciembre');
  expect(html).not.toContain(`31 de diciembre de ${y}`);
  expect(html).not.toContain('Hora por confirmar');
 });
 it('otro año sí muestra año; rango cruza año',()=>{
  expect(render({...ev,date:`${y+1}-01-11`})).toContain(`11 de enero de ${y+1}`);
  const range=render({...ev,date:`${y}-12-31`,end_date:`${y+1}-01-02`});
  expect(range).toContain(`al 2 de enero de ${y+1}`);
 });
 it('Cómo llegar negro claro, blanco oscuro; Compartir rojo',()=>{
  expect(render()).toContain('background:#111111;color:#FFFFFF');
  expect(render(ev,darkT)).toContain('background:#FFFFFF;color:#111111');
  expect(render()).toContain('#FA2D48');
 });
 it('categoría gris pequeña, gratuita píldora verde, círculos foto',()=>{
  expect(modalSrc).toContain('fontSize: 12, fontWeight: 700');
  expect(modalSrc).toContain('color: T.sub');
  expect(modalSrc).toContain('rgba(34,197,94,0.14)');
  expect(modalSrc).toContain('color: dark ? "#4ADE80" : "#15803D"');
  expect(modalSrc.match(/rgba\(0,0,0,0\.38\)/g).length).toBeGreaterThanOrEqual(3);
 });
});
