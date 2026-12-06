/* Probador de colores: cambia el color de una imagen con fondo transparente conservando luces y sombras.
   Trabaja sobre arreglos RGBA (los de canvas ImageData.data). Sin dependencias. */
(function (root) {
  function hexToRgb(hex) {
    var h = String(hex || '').replace('#', '').trim();
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return [128, 128, 128];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }

  // Luminosidad media de los píxeles visibles (0 a 255), ponderada por su opacidad.
  function luminanciaMedia(src) {
    var suma = 0, peso = 0;
    for (var i = 0; i < src.length; i += 4) {
      var a = src[i + 3];
      if (!a) continue;
      var l = 0.2126 * src[i] + 0.7152 * src[i + 1] + 0.0722 * src[i + 2];
      suma += l * a; peso += a;
    }
    return peso ? suma / peso : 128;
  }

  // Escribe en dst el resultado de teñir src con el color hex. Los píxeles transparentes quedan transparentes.
  function aplicarTinte(src, dst, hex, lumMedia) {
    var c = hexToRgb(hex);
    var lm = lumMedia || luminanciaMedia(src);
    if (lm < 1) lm = 1;
    for (var i = 0; i < src.length; i += 4) {
      var a = src[i + 3];
      dst[i + 3] = a;
      if (!a) { dst[i] = dst[i + 1] = dst[i + 2] = 0; continue; }
      var l = 0.2126 * src[i] + 0.7152 * src[i + 1] + 0.0722 * src[i + 2];
      var sombra = l / lm;
      if (sombra < 0.3) sombra = 0.3; else if (sombra > 1.6) sombra = 1.6;
      var r = c[0] * sombra, g = c[1] * sombra, b = c[2] * sombra;
      dst[i] = r > 255 ? 255 : r;
      dst[i + 1] = g > 255 ? 255 : g;
      dst[i + 2] = b > 255 ? 255 : b;
    }
    return dst;
  }

  // Porcentaje de píxeles con algo de transparencia (para avisar si la imagen no tiene fondo transparente).
  function porcentajeTransparente(src) {
    var total = src.length / 4, t = 0;
    for (var i = 3; i < src.length; i += 4) if (src[i] < 250) t++;
    return total ? t / total * 100 : 0;
  }

  var api = { hexToRgb: hexToRgb, luminanciaMedia: luminanciaMedia, aplicarTinte: aplicarTinte, porcentajeTransparente: porcentajeTransparente };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Tinte = api;
})(typeof window !== 'undefined' ? window : this);
