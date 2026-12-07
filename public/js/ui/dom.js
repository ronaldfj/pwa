/* Utilidades de interfaz compartidas por todas las pantallas.
   Las vistas arman HTML como texto: TODO dato del usuario pasa por esc(). */

/** Contenedor principal donde se pinta la pantalla actual. */
export const appRoot = () => document.getElementById('app');

/** Crea un <div> con ese HTML. Para usar el nodo de adentro: .firstChild. */
export function div(html){
  const node = document.createElement('div');
  node.innerHTML = html;
  return node;
}

/** Agrega el HTML a la pantalla y devuelve su contenedor, para enganchar eventos. */
export function append(html){
  const node = div(html);
  appRoot().appendChild(node);
  return node;
}

/** Aplica el tema y pinta la barra del sistema con el fondo del tema (lee el token, no un hex aparte). */
export function applyTheme(theme){
  document.documentElement.dataset.theme = theme === 'dark' ? 'dark' : 'light';
  const themeColor = document.getElementById('themecolor');
  if(themeColor) themeColor.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || themeColor.content;
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function esc(value){ return String(value).replace(/[&<>"']/g, c => ESCAPES[c]); }

const TOAST_MS = 2300;
export function toast(message){
  const node = document.getElementById('toast');
  node.textContent = message;
  node.classList.add('show');
  setTimeout(() => node.classList.remove('show'), TOAST_MS);
}

export const plural = (n, one, many) => n === 1 ? one : many;

/* ----- Piezas de HTML ----- */

export function areaTag(area){
  return '<span class="atag" style="background:' + area.bg + '; color:' + area.color + ';">' + area.nom + '</span>';
}

export function progressBar(pct, color){
  return '<div class="pbar"><i style="width:' + pct + '%;' + (color ? ' background:' + color + ';' : '') + '"></i></div>';
}

/** Círculos numerados de los pasos de un ritual: hechos ✓, actual resaltado. */
export function ritualSteps(current, total){
  let html = '';
  for(let i = 1; i <= total; i++){
    if(i > 1) html += '<div class="rline' + (i <= current ? ' done' : '') + '"></div>';
    html += '<div class="rstep' + (i === current ? ' active' : (i < current ? ' done' : '')) + '">' + (i < current ? '✓' : i) + '</div>';
  }
  return '<div class="rsteps">' + html + '</div>';
}

/** Medidor semicircular de 0 a 10. */
export function gauge(score, color){
  const length = 126, offset = Math.max(0, Math.round(length - (score / 10) * length));
  const arc = 'd="M 10 55 A 40 40 0 0 1 90 55" fill="none" stroke-width="9" stroke-linecap="round"';
  return '<svg viewBox="0 0 100 60" class="arcwrap" role="img"><title>Medidor</title>' +
    '<path ' + arc + ' stroke="var(--line)"/>' +
    '<path ' + arc + ' stroke="' + color + '" stroke-dasharray="' + length + '" stroke-dashoffset="' + offset + '"/></svg>';
}

/** Botón "← Volver" al inicio de la pantalla. */
export function backButton(onClick){
  append('<button class="back">← Volver</button>').firstChild.onclick = onClick;
}

/** Fila navegable de Ajustes y Hoy: título, subtítulo y flecha. */
export function navRow(title, subtitle){
  return '<button class="row"><span><div style="font-size:14px; font-weight:600;">' + title + '</div>' +
    '<div class="sub" style="margin:0; font-size:11.5px;">' + subtitle + '</div></span>' +
    '<span style="color:var(--muted);">›</span></button>';
}

/** Escala 1–10 dentro de `container`. Marca la elección sin repintar la pantalla. */
export function scalePicker(container, selected, onPick){
  for(let i = 1; i <= 10; i++){
    const button = document.createElement('button');
    button.textContent = i;
    button.setAttribute('aria-pressed', i === selected ? 'true' : 'false');
    if(i === selected) button.classList.add('picked');
    button.onclick = () => {
      container.querySelectorAll('button').forEach(b => { b.classList.remove('picked'); b.setAttribute('aria-pressed', 'false'); });
      button.classList.add('picked');
      button.setAttribute('aria-pressed', 'true');
      onPick(i);
    };
    container.appendChild(button);
  }
}

/** Opciones de un <select> de áreas. */
export function areaOptions(areas, selected){
  return Object.keys(areas).map(k => '<option value="' + k + '"' + (k === selected ? ' selected' : '') + '>' + areas[k].nom + '</option>').join('');
}
