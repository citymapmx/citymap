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
const render = (ev) => renderToStaticMarkup(<EventInformation event={ev} T={T} hidePriceRow onShare={() => {}} />);

// Opción A (Jonathan, 16 dic 2026): póster completo (sin cambio),
// cuenta atrás en píldora, fecha y lugar arriba, descripción abajo,
// sin botón de entradas en gratuitos.
describe('evento opción A', () => {
  it('cuenta atrás honesta en días y orden fecha/lugar antes que descripción', () => {
    const html = render(posada);
    expect(html).toContain('Faltan 2 días');
    // Sin círculo con el número: no se repite (Jonathan, 16 dic 2026,
    // captura América vs León: «38 / Faltan 38 días»).
    expect(html).not.toContain('>2<');
    expect(html.match(/Faltan 2 días/g)).toHaveLength(1);
    expect(html).not.toContain('Hora por confirmar');
    expect(html.indexOf('Faltan 2 días')).toBeLessThan(html.indexOf('Puerta Negra Cantina Mexicana'));
    expect(html.indexOf('Puerta Negra Cantina Mexicana')).toBeLessThan(html.indexOf('Acerca del evento'));
  });
  it('gratuito sin duplicados: un Cómo llegar, Compartir y sin botón Calendario', () => {
    expect(renderToStaticMarkup(<EventTicketBar event={posada} T={T} onShare={()=>{}} />)).not.toContain('Consultar entradas');
    const html = render(posada);
    expect(html.match(/Cómo llegar/g)).toHaveLength(1);
    expect(html).toContain('Compartir');
    expect(html).not.toContain('>Calendario<');
    expect(html).toContain('Añadir a mi calendario');
    // La fecha completa aparece una sola vez (no dentro de la cuenta atrás)
    const fecha = html.match(/de diciembre de|de enero de|de febrero de|de marzo de|de abril de|de mayo de|de junio de|de julio de|de agosto de|de septiembre de|de octubre de|de noviembre de/g) || [];
    expect(fecha).toHaveLength(1);
  });
  it('de pago conserva Comprar boletos; hoy/mañana y pasado sin cuenta atrás', () => {
    const paid = { ...posada, price_type:'paid', price:500 };
    expect(renderToStaticMarkup(<EventTicketBar event={paid} T={T} />)).toContain('Comprar boletos');
    // Botones también en de pago (Jonathan, 16 dic 2026, captura del
    // béisbol: no salían) y sin el enlace duplicado bajo la dirección.
    const paidHtml = render(paid);
    expect(paidHtml.match(/Cómo llegar/g)).toHaveLength(1);
    expect(paidHtml).not.toContain('Cómo llegar ↗');
    expect(paidHtml).toContain('Compartir');
    // Y sin precio publicado (Consultar entradas abajo) igual.
    const noPrice = { ...posada, price_type:undefined, price:undefined };
    expect(render(noPrice).match(/Cómo llegar/g)).toHaveLength(1);
    expect(render(noPrice)).toContain('Compartir');
    // Cuando es hoy no va el círculo con «0» ni la píldora ancha vacía
    // (Jonathan, 16 dic 2026, captura de Navidalia): píldora compacta
    // con punto verde y texto según el caso.
    const hoy = render({ ...posada, date: day(0) });
    expect(hoy).toContain('¡Es hoy!');
    expect(hoy).not.toContain('>0<');
    expect(hoy).toContain('display:inline-flex');
    expect(render({ ...posada, date: day(0), end_date: day(5) })).toContain('Empieza hoy');
    const enCurso = render({ ...posada, date: day(-12), end_date: day(14) });
    expect(enCurso).toContain('En curso · Hoy');
    expect(enCurso).not.toContain('>0<');
    const manana = render({ ...posada, date: day(1) });
    expect(manana).toContain('Mañana');
    expect(manana).not.toContain('>1<');
    expect(render({ ...posada, date: day(-3) })).not.toContain('Faltan');
    expect(render({ ...posada, is_recurring:true })).not.toContain('Faltan 2 días');
  });
  it('la hora con peso visual: color del tema, negrita y más grande que la fecha', () => {
    // Jonathan, 16 dic 2026 (captura América vs León): la hora en
    // gris chico «no se nota». Sin tarjeta negra va en T.text.
    const html = render({ ...posada, date: day(38), time: '19:00' });
    expect(html).toContain('Faltan 38 días');
    expect(html).not.toContain('>38<');
    expect(html).toContain('7:00 p. m.');
    expect(html).toMatch(/color:#111;font-size:17px;line-height:1\.4;font-weight:850[^>]*>7:00 p\. m\.</);
  });
});
