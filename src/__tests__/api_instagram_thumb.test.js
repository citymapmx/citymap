// Portada real del reel (18 dic 2026): el parser del og:image de la
// página embed solo acepta imágenes de CDN de Instagram/Facebook;
// cualquier otro host se rechaza (la rama nunca pide URLs del
// cliente: el código se valida y el host de lectura es fijo).
import { describe, expect, it } from 'vitest';
import { parseInstagramThumb } from '../../api/tiktok-resolve.js';

describe('parseInstagramThumb', () => {
  it('extrae el og:image del embed y desescapa &amp;', () => {
    const html = '<meta property="og:image" content="https://scontent.cdninstagram.com/v/t51/portada.jpg?stp=dst-jpg&amp;oe=123" />';
    expect(parseInstagramThumb(html)).toBe('https://scontent.cdninstagram.com/v/t51/portada.jpg?stp=dst-jpg&oe=123');
  });

  it('acepta content antes que property y twitter:image', () => {
    const html = '<meta content="https://scontent.xx.fbcdn.net/portada.jpg" name="twitter:image" />';
    expect(parseInstagramThumb(html)).toBe('https://scontent.xx.fbcdn.net/portada.jpg');
  });

  it('rechaza hosts ajenos, http y HTML sin portada', () => {
    expect(parseInstagramThumb('<meta property="og:image" content="https://evil.example/x.jpg" />')).toBeNull();
    expect(parseInstagramThumb('<meta property="og:image" content="http://scontent.cdninstagram.com/x.jpg" />')).toBeNull();
    expect(parseInstagramThumb('<html>sin portada</html>')).toBeNull();
    expect(parseInstagramThumb('')).toBeNull();
    expect(parseInstagramThumb(null)).toBeNull();
  });
});
