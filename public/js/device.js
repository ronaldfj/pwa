/* Detalles del dispositivo que usan varias partes de la app. */

/** true en la PWA anclada a la pantalla de inicio (iPhone o Android). */
export function isStandalone(){
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    || window.navigator.standalone === true;
}

/** Vibración corta de confirmación; se ignora donde no existe (iPhone). */
export function vibrate(pattern){
  try{ if(navigator.vibrate) navigator.vibrate(pattern); }catch(e){ /* no soportado */ }
}
