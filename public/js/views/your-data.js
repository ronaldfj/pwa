/* Tus datos: descargar respaldo, importar (fusiona), copias locales del
   dispositivo y borrado protegido (exige respaldo y escribir BORRAR). */

import { append, div, esc, toast, backButton } from '../ui/dom.js';
import { go, view, render } from '../ui/router.js';
import { state, session, save, resetState, saveLocalCopy, whenSaved } from '../store.js';
import { cloud } from '../firebase.js';
import { localBackups } from '../local-backups.js';
import { downloadJSON, downloadBackup, validateBackup, mergeBackup, applyMerge, MAX_BACKUP_BYTES } from '../backup.js';
import { SCHEMA_VERSION } from '../migrations.js';
import { formatMoment } from '../dates.js';

export function renderYourData(){
  backButton(() => go('ajustes'));
  append('<div style="margin-bottom:14px;"><h1>Tus datos</h1><div class="sub">Tu historial vive en la nube con tu cuenta. Aquí guardas una copia tuya, fuera de Fénix.</div></div>');
  renderDownload();
  const showPreview = renderImport();
  renderLocalCopies(showPreview);
  renderDeleteAll();
}

function renderDownload(){
  append('<div class="card"><div class="secthead">Respaldo</div>' +
    '<div class="sub" style="margin:0;">Descarga un archivo con tus metas, acciones, logros y tus ' + Object.keys(state.logs).length + ' días registrados. Guárdalo en Archivos, iCloud o tu correo.</div>' +
    '<button class="btn primary" id="ex">Descargar mi respaldo</button></div>')
    .querySelector('#ex').onclick = async () => { if(await downloadBackup()) toast('Respaldo listo.'); };
}

/* ----- Importar ----- */

/** Pinta la tarjeta de importar y devuelve showPreview(backup, origen) para reutilizarla al restaurar una copia. */
function renderImport(){
  const card = append('<div class="card"><div class="secthead">Importar un respaldo</div>' +
    '<div class="sub" style="margin:0;">Fusiona: solo agrega lo que falta. Nunca borra ni cambia lo que ya tienes. Antes se guarda una copia local.</div>' +
    '<label class="btn" style="text-align:center; display:block; font-size:15px; color:var(--text); border-radius:12px; cursor:pointer;">Elegir archivo…' +
    '<input type="file" id="fi" accept="application/json,.json" style="display:none;"></label><div id="pv"></div></div>');
  const preview = card.querySelector('#pv');
  const showPreview = (backup, origin) => {
    preview.innerHTML = '';
    preview.appendChild(mergePreview(backup, origin, () => { preview.innerHTML = ''; }));
    return card;
  };
  card.querySelector('#fi').onchange = async ev => {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = '';
    if(!file) return;
    if(file.size > MAX_BACKUP_BYTES){ toast('El archivo es demasiado grande para ser un respaldo.'); return; }
    let data;
    try{ data = JSON.parse(await file.text()); }catch(e){ toast('No se pudo leer el archivo.'); return; }
    const backup = validateBackup(data);
    if(backup.error){ preview.innerHTML = ''; preview.appendChild(div('<div class="msgbox" style="color:var(--risk);">' + esc(backup.error) + '</div>')); return; }
    showPreview(backup, 'archivo del ' + (data.exportadoEn ? formatMoment(data.exportadoEn) : 'respaldo'));
  };
  return showPreview;
}

function mergeSummaryHTML(report, discarded){
  const rows = [
    ['Metas nuevas', report.metas], ['Acciones nuevas', report.acciones], ['Logros nuevos', report.logros], ['Días agregados', report.dias],
    ['Días que ya tenías (se conservan los tuyos)', report.diasConservados]];
  if(report.accionesOmitidas) rows.push(['Acciones omitidas por el máximo de 5 por día', report.accionesOmitidas]);
  if(discarded) rows.push(['Días ilegibles que se ignoran', discarded]);
  return rows.map(([label, n]) => '<div style="display:flex; justify-content:space-between; font-size:13px; padding:5px 0; border-bottom:1px solid var(--line);"><span>' + label + '</span><b style="font-variant-numeric:tabular-nums;">' + n + '</b></div>').join('');
}

function mergePreview(backup, origin, onCancel){
  const merge = mergeBackup(backup), r = merge.report;
  const nothingNew = !r.metas && !r.acciones && !r.logros && !r.dias;
  const node = div('<div style="margin-top:12px;"><div class="secthead">Vista previa · ' + esc(origin) + '</div>' + mergeSummaryHTML(r, backup.discarded) +
    (nothingNew ? '<div class="sub" style="margin-top:10px;">No hay nada nuevo que agregar: ya tienes todo lo de este respaldo.</div>'
      : '<button class="btn primary" id="go">Fusionar con mis datos</button>') +
    '<button class="btn ghost" id="cx">Cancelar</button></div>');
  node.querySelector('#cx').onclick = onCancel;
  const confirmButton = node.querySelector('#go');
  if(confirmButton) confirmButton.onclick = async () => {
    confirmButton.disabled = true; confirmButton.textContent = 'Importando…';
    if(await applyMerge(merge)){
      render();
      toast('Importado: ' + r.dias + ' días, ' + r.metas + ' metas, ' + r.logros + ' logros.');
    }else{ confirmButton.disabled = false; confirmButton.textContent = 'Fusionar con mis datos'; }
  };
  return node;
}

/* ----- Copias locales ----- */
function renderLocalCopies(showPreview){
  const list = append('<div class="card"><div class="secthead">Copias en este dispositivo</div>' +
    '<div class="sub" style="margin:0;">Fénix guarda una copia al día y antes de importar, borrar o migrar. Se conservan las últimas 7 y se borran al cerrar sesión.</div><div id="bl"><div class="sub">Cargando…</div></div></div>').querySelector('#bl');
  localBackups.list(session.user.uid).then(copies => {
    list.innerHTML = '';
    if(!copies.length){ list.appendChild(div('<div class="sub">Aún no hay copias en este dispositivo.</div>')); return; }
    copies.forEach(copy => list.appendChild(localCopyRow(copy, showPreview)));
  }).catch(() => { list.innerHTML = '<div class="sub">Este navegador no permite copias locales. Usa "Descargar mi respaldo".</div>'; });
}

function localCopyRow(copy, showPreview){
  const days = Object.values(copy.data.logs || {}).reduce((n, month) => n + Object.keys(month).length, 0);
  const button = (action, label) => '<button class="btn" style="margin:0; width:auto; padding:10px 12px; font-size:13px;" data-a="' + action + '">' + label + '</button>';
  const row = div('<div style="display:flex; align-items:center; gap:8px; padding:9px 0; border-bottom:1px solid var(--line);">' +
    '<span style="flex:1; font-size:13px;">' + esc(formatMoment(copy.at)) + '<div class="sub" style="margin:0; font-size:11.5px;">' + esc(copy.reason) + ' · ' + days + ' días</div></span>' +
    button('dl', 'Descargar') + button('rs', 'Restaurar') + '</div>');
  row.querySelector('[data-a=dl]').onclick = () => downloadJSON(copy.data, 'fenix-copia-' + copy.day + '.json');
  // Restaurar = importar la copia: misma vista previa y misma fusión.
  row.querySelector('[data-a=rs]').onclick = () => {
    const backup = validateBackup(copy.data);
    if(backup.error){ toast(backup.error); return; }
    showPreview(backup, 'copia del ' + formatMoment(copy.at)).scrollIntoView({ behavior: 'smooth' });
  };
  return row;
}

/* ----- Borrado protegido ----- */
function renderDeleteAll(){
  const card = append('<div class="card" style="border-color:var(--riskbg);"><div class="secthead" style="color:var(--risk);">Borrar todos mis datos</div>' +
    '<div class="sub" style="margin:0;">Borra metas, acciones, registros y logros de tu cuenta. No se puede deshacer desde la nube.</div>' +
    '<button class="btn" id="b1">1. Descargar respaldo antes de borrar' + (view.exportado ? ' ✓' : '') + '</button>' +
    '<label for="bt" style="display:block; margin-top:10px;">2. Escribe BORRAR para confirmar</label>' +
    '<input type="text" id="bt" autocomplete="off" autocapitalize="characters">' +
    '<button class="btn" id="b2" disabled style="text-align:center; color:var(--risk); border-color:var(--risk); opacity:.45;">Borrar todo</button></div>');
  const download = card.querySelector('#b1'), typed = card.querySelector('#bt'), deleteButton = card.querySelector('#b2');
  const updateEnabled = () => {
    const ready = !!view.exportado && typed.value.trim().toUpperCase() === 'BORRAR';
    deleteButton.disabled = !ready;
    deleteButton.style.opacity = ready ? '1' : '.45';
  };
  typed.oninput = updateEnabled;
  download.onclick = async () => {
    if(!await downloadBackup()) return;
    view.exportado = true;
    download.textContent = '1. Descargar respaldo antes de borrar ✓';
    updateEnabled();
  };
  deleteButton.onclick = async () => {
    if(deleteButton.disabled) return;
    deleteButton.disabled = true; deleteButton.textContent = 'Borrando…';
    await deleteEverything();
    go('hoy');
  };
}

/** Copia local, borrado en la nube y estado vacío. Mientras dura, no se pintan cambios remotos a medias. */
async function deleteEverything(){
  await saveLocalCopy('antes de borrar');
  await cloud.withRemoteUpdatesPaused(async () => {
    try{
      await whenSaved();
      await cloud.deleteAllUserData();
      resetState({ goals: [], schemaVersion: SCHEMA_VERSION });
      await save();
      toast('Datos borrados. Tu copia local sigue en "Tus datos" hasta que cierres sesión.');
    }catch(e){
      toast('No se pudieron borrar los datos. Intenta de nuevo.');
    }
  });
}
