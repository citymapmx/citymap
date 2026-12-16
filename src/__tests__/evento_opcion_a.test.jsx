import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import EventInformation, { EventTicketBar } from '../components/detail/EventInformation.jsx';

const T = { text:'#111', sub:'#666', bg:'#fff', border:'#ddd', white:'#fff', shadow:'none', dark:false, green:'#000', greenD:'#000' };
const day = (offset) => { const d = new Date(); d.setDate(d.getDate()+offset);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const posada = { title:'Posada Navideña — Puerta Negra', date: day(2), venue_name:'Puerta Negra Cantina Mexicana',
  venue_address:'Av. Insurgentes 542, Tepic, Nay.', description:'Posada al estilo vaquero.', price_type:'free', price:0,
  booking_config:{ enabled:true, type:'external', externalLinks:[{platform:'comprar_entradas',url:'https://tickets.example.com/x'}] } };
const render = (ev) => renderToStaticMarkup(<EventInformation event={ev} T={T} hidePriceRow />);

// Opción A (Jonathan, 16 dic 2026): póster completo (sin cambio),
// cuenta atrás en píldora, fecha y lugar arriba, descripción abajo,
// sin botón de entradas en gratuitos.
describe('evento opción A', () => {
  it('cuenta atrás honesta en días y orden fecha/lugar antes que descripción', () => {
    const html = render(posada);
    expect(html).toContain('Faltan 2 días');
    expect(html).toContain('Hora por confirmar');
    expect(html.indexOf('Faltan 2 días')).toBeLessThan(html.indexOf('Puerta Negra Cantina Mexicana'));
    expect(html.indexOf('Puerta Negra Cantina Mexicana')).toBeLessThan(html.indexOf('Acerca del evento'));
  });
  it('gratuito: sin barra de entradas, con Cómo llegar y Calendario', () => {
    expect(renderToStaticMarkup(<EventTicketBar event={posada} T={T} onShare={()=>{}} />)).not.toContain('Consultar entradas');
    const html = render(posada);
    expect(html).toContain('Cómo llegar');
    expect(html).toContain('Calendario');
  });
  it('de pago conserva Comprar boletos; hoy/mañana y pasado sin cuenta atrás', () => {
    const paid = { ...posada, price_type:'paid', price:500 };
    expect(renderToStaticMarkup(<EventTicketBar event={paid} T={T} />)).toContain('Comprar boletos');
    expect(render({ ...posada, date: day(0) })).toContain('>Hoy<');
    expect(render({ ...posada, date: day(1) })).toContain('Mañana');
    expect(render({ ...posada, date: day(-3) })).not.toContain('Faltan');
    expect(render({ ...posada, is_recurring:true })).not.toContain('Faltan 2 días');
  });
});
