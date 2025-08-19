// ZenStream - core logic
const $ = sel => document.querySelector(sel);
const $$ = sel => Array.from(document.querySelectorAll(sel));

const audio = $('#audio');
const playBtn = $('#playBtn');
const stopBtn = $('#stopBtn');
const volumeKnob = $('#volumeKnob');
const stationList = $('#stationList');
const manageList = $('#manageList');
const nameInput = $('#nameInput');
const urlInput = $('#urlInput');
const typeInput = $('#typeInput');
const favInput = $('#favInput');
const addForm = $('#addForm');
const resetFormBtn = $('#resetForm');
const exportBtn = $('#exportBtn');
const importInput = $('#importInput');
const defaultsBtn = $('#defaultsBtn');
const clearBtn = $('#clearBtn');
const currentStation = $('#currentStation');
const metaText = $('#metaText');
const sleepBtn = $('#sleepBtn');
const sleepBadge = $('#sleepBadge');
const sleepLeft = $('#sleepLeft');
const playingBadge = $('#playingBadge');
const prevStationBtn = $('#prevStation');
const nextStationBtn = $('#nextStation');
const themeSelect = $('#themeSelect');
const defaultVolume = $('#defaultVolume');
const forceHttp = $('#forceHttp');
const autoplayOnSelect = $('#autoplayOnSelect');
const bufferAuto = $('#bufferAuto');
const openHttp = $('#openHttp');
const greeting = $('#greeting');
const todayDate = $('#todayDate');
const slider = $('#slider');

const tabs = $$('.tab');
let currentIndex = 0;

// Swipe slider
let startX = 0, curr = 0;
slider.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, {passive:true});
slider.addEventListener('touchmove', e => {
  const dx = e.touches[0].clientX - startX;
  slider.style.transform = `translateX(${dx - currentIndex*window.innerWidth}px)`;
}, {passive:true});
slider.addEventListener('touchend', e => {
  const dx = e.changedTouches[0].clientX - startX;
  if (Math.abs(dx) > 60) {
    currentIndex = Math.max(0, Math.min(2, currentIndex + (dx > 0 ? -1 : 1)));
  }
  goTo(currentIndex);
});
function goTo(i){
  tabs.forEach((t,idx)=> t.classList.toggle('active', idx===i));
  slider.style.transform = `translateX(-${i*100}%)`;
}
tabs.forEach(t => t.addEventListener('click', () => { currentIndex = +t.dataset.index; goTo(currentIndex);}));

// Time + greeting + theme auto
function fmtDate(d){
  return d.toLocaleDateString('fr-FR', {weekday:'long', day:'2-digit', month:'long', year:'numeric'});
}
function updateTimeTheme(){
  const now = new Date();
  todayDate.textContent = fmtDate(now);
  const hr = now.getHours();
  $('#app').dataset.hour = hr;
  let theme = load('theme','auto');
  if(theme==='auto'){
    if(hr<6) setTheme('night', false);
    else if (hr<10) setTheme('dawn', false);
    else if (hr<18) setTheme('day', false);
    else setTheme('dusk', false);
  } else {
    setTheme(theme, false);
  }
  greeting.textContent = hr<12 ? 'Bonjour' : (hr<18 ? 'Bon après‑midi' : 'Bonsoir');
}
setInterval(updateTimeTheme, 60*1000);
updateTimeTheme();

function setTheme(name, persist=true){
  document.body.classList.remove('theme-auto','theme-dawn','theme-day','theme-dusk','theme-night');
  document.body.classList.add('theme-'+name);
  if(persist) save('theme', name);
  themeSelect.value = name;
}
themeSelect.addEventListener('change', e => setTheme(e.target.value));

// Storage helpers
function save(key, val){ localStorage.setItem('zen_'+key, JSON.stringify(val)); }
function load(key, fallback){ const v = localStorage.getItem('zen_'+key); return v ? JSON.parse(v) : fallback; }

// Default stations
const DEFAULTS = [
  {name:'FIP (AAC)', url:'http://icecast.radiofrance.fr/fip-hifi.aac', type:'audio/aacp', fav:true},
  {name:'Radio Swiss Jazz (MP3)', url:'http://stream.srg-ssr.ch/m/rsj/mp3_128', type:'audio/mpeg', fav:false},
  {name:'KEXP (MP3)', url:'http://live-mp3-128.kexp.org/kexp128.mp3', type:'audio/mpeg', fav:false},
];

let library = load('library', null);
if(!library || !Array.isArray(library) || library.length===0){ library = DEFAULTS.slice(); save('library', library); }

let state = {
  index: -1,
  sleepTimer: null,
  sleepEnds: null,
};

// Build UI lists
function rebuildLists(){
  // Player list (panel 1)
  stationList.innerHTML = '';
  library.forEach((s, idx) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <div class="row"><div class="name">${s.name}</div><button class="btn primary">Lire</button></div>
      <div class="row"><span class="small url">${s.url}</span><span class="${s.fav?'fav':''}">☆</span></div>`;
    li.querySelector('.btn').addEventListener('click', () => selectStation(idx, true));
    li.querySelector('.fav').addEventListener('click', () => { s.fav=!s.fav; save('library',library); rebuildLists(); });
    li.addEventListener('click', (e)=> { if(!e.target.classList.contains('btn')) selectStation(idx, true); });
    stationList.appendChild(li);
  });

  // Manage list (panel 2)
  manageList.innerHTML = '';
  library.forEach((s, idx) => {
    const row = document.createElement('li');
    row.className='manage-item';
    row.innerHTML = `
      <button class="icon-btn ${s.fav?'fav':''}" title="Favori">☆</button>
      <div class="name">${s.name}</div>
      <div class="url">${s.url}</div>
      <button class="icon-btn" title="Monter">▲</button>
      <button class="icon-btn" title="Descendre">▼</button>
      <button class="icon-btn" title="Éditer">✎</button>
      <button class="icon-btn" title="Supprimer">🗑</button>
    `;
    const [favBtn, , , upBtn, downBtn, editBtn, delBtn] = row.querySelectorAll('button');
    favBtn.addEventListener('click', ()=>{ s.fav=!s.fav; save('library',library); rebuildLists(); });
    upBtn.addEventListener('click', ()=>{ if(idx>0){ [library[idx-1],library[idx]]=[library[idx],library[idx-1]]; save('library',library); rebuildLists(); }});
    downBtn.addEventListener('click', ()=>{ if(idx<library.length-1){ [library[idx+1],library[idx]]=[library[idx],library[idx+1]]; save('library',library); rebuildLists(); }});
    editBtn.addEventListener('click', ()=>{
      nameInput.value = s.name; urlInput.value = s.url; typeInput.value = s.type || 'audio/mpeg'; favInput.checked = !!s.fav;
      addForm.dataset.editIndex = idx;
      goTo(1);
    });
    delBtn.addEventListener('click', ()=>{
      if(confirm('Supprimer ce flux ?')){ library.splice(idx,1); save('library',library); rebuildLists(); }
    });
    manageList.appendChild(row);
  });
}
rebuildLists();

// Selecting and playing
function selectStation(idx, userGesture=false){
  state.index = idx;
  const s = library[idx];
  if(!s) return;
  currentStation.textContent = s.name;
  metaText.textContent = s.url;
  let src = s.url;
  if(forceHttp.checked && src.startsWith('https://')) src = 'http://' + src.slice(8);
  audio.src = src;
  audio.type = s.type || '';
  if(bufferAuto.checked){ audio.preload='auto'; } else { audio.preload='none'; }
  audio.volume = (defaultVolume.value|0)/100;
  if(autoplayOnSelect.checked || userGesture){ play(); }
  updateMediaSession();
}
prevStationBtn.addEventListener('click', ()=>{
  if(library.length===0) return;
  const i = state.index <= 0 ? library.length-1 : state.index-1;
  selectStation(i, true);
});
nextStationBtn.addEventListener('click', ()=>{
  if(library.length===0) return;
  const i = state.index >= library.length-1 ? 0 : state.index+1;
  selectStation(i, true);
});

function play(){
  audio.play().then(()=>{
    playBtn.textContent='⏸';
    playingBadge.classList.remove('hidden');
  }).catch(err=>{
    console.warn('Play error', err);
    alert('Lecture impossible. Si le flux est en http:// et cette page en https://, cela peut être bloqué.');
  });
}
function pause(){ audio.pause(); playBtn.textContent='▶'; playingBadge.classList.add('hidden'); }
playBtn.addEventListener('click', ()=> audio.paused ? play() : pause());
stopBtn.addEventListener('click', ()=>{ pause(); audio.src=''; metaText.textContent='—'; });

// Volume knob: map 0..100 to angle -135..135
function setKnobAngle(val){
  const angle = -135 + (val/100)*270;
  $('.knob-face').style.transform = `rotate(${angle}deg)`;
}
volumeKnob.addEventListener('input', e => {
  const v = e.target.value|0;
  setKnobAngle(v);
  audio.volume = v/100;
  save('volume', v);
});
// init volume
const savedVol = load('volume', 75);
volumeKnob.value = savedVol;
defaultVolume.value = savedVol;
audio.volume = savedVol/100;
setKnobAngle(savedVol);
defaultVolume.addEventListener('input', e=> save('volume', e.target.value|0));

// Add/Edit form
addForm.addEventListener('submit', e=>{
  e.preventDefault();
  const s = {name:nameInput.value.trim(), url:urlInput.value.trim(), type:typeInput.value, fav:favInput.checked};
  const edit = addForm.dataset.editIndex;
  if(edit!==undefined && edit!==''){
    library[+edit] = s;
    addForm.dataset.editIndex='';
  } else {
    library.push(s);
  }
  save('library', library);
  nameInput.value=''; urlInput.value=''; favInput.checked=false; typeInput.value='audio/mpeg';
  rebuildLists();
});
resetFormBtn.addEventListener('click', ()=>{
  nameInput.value=''; urlInput.value=''; favInput.checked=false; typeInput.value='audio/mpeg'; addForm.dataset.editIndex='';
});

// Export/Import
exportBtn.addEventListener('click', ()=>{
  const blob = new Blob([JSON.stringify({library}, null, 2)], {type:'application/json'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'zenstream.jison';
  a.click();
  URL.revokeObjectURL(a.href);
});
importInput.addEventListener('change', e=>{
  const file = e.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try{
      const data = JSON.parse(reader.result);
      if(data && Array.isArray(data.library)){
        library = data.library;
        save('library', library);
        rebuildLists();
        alert('Import terminé.');
      } else alert('Fichier invalide.');
    }catch(err){ alert('Impossible de lire ce fichier'); }
  };
  reader.readAsText(file);
});
defaultsBtn.addEventListener('click', ()=>{ if(confirm('Remplacer votre bibliothèque par les flux par défaut ?')){ library = DEFAULTS.slice(); save('library', library); rebuildLists(); }});
clearBtn.addEventListener('click', ()=>{ if(confirm('Tout effacer ?')){ library = []; save('library', library); rebuildLists(); }});

// Sleep timer
sleepBtn.addEventListener('click', ()=>{
  const mins = prompt('Arrêt automatique dans combien de minutes ? (ex: 30)', '30');
  if(!mins) return;
  const ms = Math.max(1, parseInt(mins,10)) * 60000;
  if(state.sleepTimer) clearInterval(state.sleepTimer);
  state.sleepEnds = Date.now() + ms;
  sleepBadge.classList.remove('hidden');
  state.sleepTimer = setInterval(()=>{
    const left = Math.max(0, state.sleepEnds - Date.now());
    const m = Math.floor(left/60000), s = Math.floor((left%60000)/1000);
    sleepLeft.textContent = `${m}:${String(s).padStart(2,'0')}`;
    if(left<=0){ clearInterval(state.sleepTimer); state.sleepTimer=null; pause(); sleepBadge.classList.add('hidden'); }
  }, 500);
});

// Media Session integration
function updateMediaSession(){
  if('mediaSession' in navigator){
    const s = library[state.index] || {name:'ZenStream'};
    navigator.mediaSession.metadata = new MediaMetadata({
      title: s.name, artist: 'Stream', album: 'ZenStream',
      artwork: [{src:'icon.png', sizes:'512x512', type:'image/png'}]
    });
    navigator.mediaSession.setActionHandler('play', ()=> play());
    navigator.mediaSession.setActionHandler('pause', ()=> pause());
    navigator.mediaSession.setActionHandler('previoustrack', ()=> prevStationBtn.click());
    navigator.mediaSession.setActionHandler('nexttrack', ()=> nextStationBtn.click());
  }
}

// Force HTTP hint and open link
function updateHttpHint(){
  const https = location.protocol === 'https:';
  $('#httpHint').textContent = https ? 'Cette page est en https:// . Les flux en http:// peuvent être bloqués par le navigateur. Utilisez le bouton ci‑dessous pour ouvrir la version http:// si votre hébergement le permet.' : 'Vous êtes en http:// . Les flux http:// devraient fonctionner.';
}
updateHttpHint();
openHttp.addEventListener('click', ()=>{
  const url = new URL(location.href);
  url.protocol = 'http:';
  location.href = url.toString();
});
forceHttp.addEventListener('change', ()=> save('forceHttp', forceHttp.checked));
autoplayOnSelect.addEventListener('change', ()=> save('autoplay', autoplayOnSelect.checked));
bufferAuto.addEventListener('change', ()=> save('buffer', bufferAuto.checked));

// Load advanced prefs
forceHttp.checked = load('forceHttp', false);
autoplayOnSelect.checked = load('autoplay', true);
bufferAuto.checked = load('buffer', false);

// Auto-select first fav or first item
(function initStart(){
  const idx = library.findIndex(s => s.fav) >= 0 ? library.findIndex(s=>s.fav) : 0;
  if(library[idx]) selectStation(idx, false);
})();

// Accessibility: keyboard for tabs when on desktop
document.addEventListener('keydown', e=>{
  if(e.key==='ArrowLeft') { currentIndex = Math.max(0, currentIndex-1); goTo(currentIndex); }
  if(e.key==='ArrowRight'){ currentIndex = Math.min(2, currentIndex+1); goTo(currentIndex); }
});
