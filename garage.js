/* Garage di Lalo — studio tipo GarageBand + lezioni tipo Yousician, per i 928 brani del canzoniere.
   Riusa il motore Campionatura della pagina (campioni veri basso/batteria Karoryfer CC0,
   FluidR3 CC BY 3.0 per gli altri). Non è GarageBand di Apple né Yousician. */
(function(){
const $=id=>document.getElementById(id);
let SONGS=[],cur=null,playTimer=null,barIdx=0,seqSteps=[1,0,1,0,1,0,1,1],seqTimer=null,seqIdx=0;
let micStream=null,micCtx=null,micAn=null,micRAF=null,lessonIdx=0,score=0,hits=0,lastHit=0,rec=null,recChunks=[];
const TRACKS=[['batteria','🥁 Batteria'],['basso','🎸 Basso'],['pad','🎻 Pad archi'],['piano','🎹 Piano'],['elettrica','🎸 Elettrica'],['cori','🎤 Cori']];
function msg(t){$('garmsg').textContent=t}
function loopChords(){return ($('garchords').value||'').split(/[\s,|-]+/).filter(Boolean)}
function renderTracks(){
 const ch=loopChords();let h='';
 TRACKS.forEach(([id,label])=>{
  h+='<div class="gtrack"><button class="gtog'+(instState[id].on?' on':'')+'" data-gtog="'+id+'">'+(instState[id].on?'✓ ':'')+label+'</button><div class="gbars">';
  ch.forEach((c,i)=>{h+='<span class="gbar'+(i===barIdx?' now':'')+'" data-bar="'+i+'">'+c+'</span>'});
  h+='</div></div>'});
 $('gartracks').innerHTML=h;
 document.querySelectorAll('[data-gtog]').forEach(b=>b.onclick=()=>{setInst(b.dataset.gtog,!instState[b.dataset.gtog].on);renderTracks()});
}
function applyToBand(){
 $('chords').value=$('garchords').value;$('muspreset').value='custom';
 $('bpm').value=$('garbpm').value;$('bpmv').textContent=$('garbpm').value;
}
async function playBand(){
 applyToBand();renderTracks();
 const ok=await startMusic(false);
 if(ok===false)return;
 barIdx=0;const beatMs=60000/(+$('garbpm').value)*(+$('beats').value);
 clearInterval(playTimer);
 playTimer=setInterval(()=>{barIdx=(barIdx+1)%Math.max(1,loopChords().length);renderTracks();
  $('garpos').textContent='Battuta '+(barIdx+1)+' di '+loopChords().length+' · accordo '+loopChords()[barIdx]},beatMs);
 $('garpos').textContent='Battuta 1 di '+loopChords().length+' · accordo '+loopChords()[0];
 msg('Band partita'+(cur?(' su «'+cur[0]+'»'):'')+': batteria e basso veri, accendi/spegni le tracce mentre suona, cambia subito. Elettrica muta finché non la accendi tu.');
}
function stopBand(){stopMusic();clearInterval(playTimer);playTimer=null;$('garpos').textContent='Fermo'}
function pick(s){
 cur=s;$('garsel').textContent='🎵 '+s[0]+(s[1]?' — '+s[1]:'');
 $('garchords').value=s[2];lessonIdx=0;score=0;hits=0;renderTracks();renderLesson();
 msg('Brano caricato: giro '+s[2]+' (dalla scheda del canzoniere, correggibile qui sopra). Tocca ▶ Play band, oppure fai la lezione col microfono. Tempo non presente nelle schede: regola i BPM a orecchio.');
}
function search(){
 const q=$('garsearch').value.trim().toLowerCase();
 const res=q?SONGS.filter(s=>(s[0]+' '+s[1]).toLowerCase().includes(q)).slice(0,30):SONGS.slice(0,30);
 $('garresults').innerHTML=res.map((s,i)=>'<button class="gsong" data-i="'+SONGS.indexOf(s)+'">'+s[0]+(s[1]?' <small>'+s[1]+'</small>':'')+'<small>'+s[2]+'</small></button>').join('')||'<p class="sub">Nessun brano trovato.</p>';
 document.querySelectorAll('.gsong').forEach(b=>b.onclick=()=>pick(SONGS[+b.dataset.i]));
}
/* tastiera + pad batteria */
function noteOn(m){ensureMusCtx();try{musCtx.resume()}catch(e){}
 musMaster.gain.cancelScheduledValues(musCtx.currentTime);musMaster.gain.setValueAtTime(0.9,musCtx.currentTime);
 if(!sampleNote(musCtx,'piano',m,musCtx.currentTime+0.02,1.4,0.7,musMaster))
  osc(musCtx,'triangle',mf(m),musCtx.currentTime+0.02,1.2,0.35,musMaster)}
function drumOn(m){ensureMusCtx();try{musCtx.resume()}catch(e){}
 musMaster.gain.cancelScheduledValues(musCtx.currentTime);musMaster.gain.setValueAtTime(0.92,musCtx.currentTime);
 sampleNote(musCtx,m>=43?'tom':'batteria',m,musCtx.currentTime+0.02,0.8,0.65,musMaster)}
/* sequencer 8 passi */
function renderSeq(){$('garseq').innerHTML=seqSteps.map((on,i)=>'<button class="gstep'+(on?' on':'')+(i===seqIdx&&seqTimer?' now':'')+'" data-step="'+i+'">'+(i+1)+'</button>').join('');
 document.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{seqSteps[+b.dataset.step]=seqSteps[+b.dataset.step]?0:1;renderSeq()})}
function toggleSeq(){
 if(seqTimer){clearInterval(seqTimer);seqTimer=null;renderSeq();msg('Sequencer fermo.');return}
 const notes=[60,62,64,67,69,72,74,76];seqIdx=0;
 seqTimer=setInterval(()=>{if(seqSteps[seqIdx])noteOn(notes[seqIdx]);renderSeq();seqIdx=(seqIdx+1)%8},60000/(+$('garbpm').value)/2);
 msg('Sequencer partito: tocca i passi per accenderli/spegnerli mentre suona.');
}
/* lezioni col microfono: accordatura, nota, accordo (pennata + nota principale) */
const NOTE_NAMES=['Do','Do#','Re','Mib','Mi','Fa','Fa#','Sol','Lab','La','Sib','Si'];
function renderLesson(){
 const ch=loopChords();const target=ch[lessonIdx%ch.length]||'—';
 $('garlesson').innerHTML='Suona l’accordo <b style="font-size:26px">'+target+'</b> · giro: '+ch.map((c,i)=>i===lessonIdx%ch.length?'<b style="color:#30d158">'+c+'</b>':c).join(' – ')+
 '<br>Punteggio: <b>'+score+'</b> · accordi giusti: '+hits+' · stelle: '+'★'.repeat(Math.min(5,Math.floor(hits/4)))+'☆'.repeat(5-Math.min(5,Math.floor(hits/4)));
}
function pitch(buf,sr){
 let rms=0;for(let i=0;i<buf.length;i++)rms+=buf[i]*buf[i];rms=Math.sqrt(rms/buf.length);
 if(rms<0.02)return{f:0,rms};
 let best=-1,bestCorr=0,lastCorr=1;
 for(let lag=20;lag<600;lag++){let corr=0;for(let i=0;i<buf.length-lag;i++)corr+=buf[i]*buf[i+lag];
  corr/=(buf.length-lag);
  if(corr>0.9&&corr>lastCorr&&corr>bestCorr){bestCorr=corr;best=lag}lastCorr=corr}
 return{f:best>0?sr/best:0,rms};
}
async function micStart(){
 if(micStream){micStop();return}
 try{
  micStream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false}});
  micCtx=new (window.AudioContext||window.webkitAudioContext)();
  const src=micCtx.createMediaStreamSource(micStream);micAn=micCtx.createAnalyser();micAn.fftSize=2048;src.connect(micAn);
  $('garmic').textContent='⏹ Ferma microfono';
  msg('Microfono acceso: suona una corda per accordare, poi fai una pennata sull’accordo della lezione. Controllo pennata + nota principale, non corda per corda come Yousician.');
  const buf=new Float32Array(micAn.fftSize);
  const loop=()=>{if(!micStream)return;micAn.getFloatTimeDomainData(buf);
   const{f,rms}=pitch(buf,micCtx.sampleRate);
   if(f>50&&f<1200){const m=Math.round(69+12*Math.log2(f/440));const cents=Math.round(1200*Math.log2(f/(440*Math.pow(2,(m-69)/12))));
    $('gartuner').textContent='🎯 '+NOTE_NAMES[((m%12)+12)%12]+' '+(Math.floor(m/12)-1)+' · '+Math.round(f)+' Hz · '+(cents>0?'+':'')+cents+' cent '+(Math.abs(cents)<=15?'✓ accordata':cents>0?'(cala un po’)':'(tira un po’)');
    const ch=loopChords();const pc=parseChord(ch[lessonIdx%ch.length]);
    if(pc&&rms>0.06&&Date.now()-lastHit>900){
     const got=((m%12)+12)%12;const okNotes=pc.iv.map(iv=>(pc.root+iv)%12);
     if(okNotes.includes(got)){lastHit=Date.now();hits++;score+=100;lessonIdx++;renderLesson();
      msg('✓ Giusto! Avanti col prossimo accordo.')}
     else if(rms>0.12){lastHit=Date.now();score=Math.max(0,score-20);renderLesson();
      msg('Pennata sentita ma nota principale '+NOTE_NAMES[got]+': non è nell’accordo '+ch[lessonIdx%ch.length]+'. Riprova.')}}}
   micRAF=requestAnimationFrame(loop)};
  loop();
 }catch(e){msg('Microfono non concesso: sul PC clicca il lucchetto nella barra indirizzi di Firefox e consenti il microfono, poi riprova.')}
}
function micStop(){if(micRAF)cancelAnimationFrame(micRAF);if(micStream)micStream.getTracks().forEach(t=>t.stop());
 micStream=null;if(micCtx)micCtx.close();micCtx=null;$('garmic').textContent='🎤 Microfono: accordatura + lezione';msg('Microfono fermo.')}
/* registrazione voce/chitarra */
async function toggleRec(){
 if(rec&&rec.state==='recording'){rec.stop();return}
 try{
  const st=await navigator.mediaDevices.getUserMedia({audio:true});
  recChunks=[];rec=new MediaRecorder(st);
  rec.ondataavailable=e=>recChunks.push(e.data);
  rec.onstop=()=>{st.getTracks().forEach(t=>t.stop());
   const blob=new Blob(recChunks,{type:rec.mimeType||'audio/webm'});const url=URL.createObjectURL(blob);
   $('garrecplay').src=url;$('garrecplay').classList.remove('hidden');
   const dl=$('garrecdl');dl.href=url;dl.download='garage-di-lalo.webm';dl.classList.remove('hidden');
   $('garrec').textContent='⏺ Registra voce/chitarra';msg('Registrazione pronta: ascoltala qui sotto o scaricala.')};
  rec.start();$('garrec').textContent='⏹ Ferma registrazione';msg('Sto registrando: suona/canta, poi tocca Ferma.');
 }catch(e){msg('Microfono non concesso per registrare: consenti il microfono dal lucchetto nella barra indirizzi.')}
}
/* export MIDI del giro */
function exportMidi(){
 const ch=loopChords().map(parseChord).filter(Boolean);if(!ch.length){msg('Nessun accordo da esportare.');return}
 const bpm=+$('garbpm').value,mpq=Math.round(60000000/bpm);
 const vlq=n=>{let b=[n&127];n>>=7;while(n){b.unshift((n&127)|128);n>>=7}return b};
 let ev=[];const push=(d,...bytes)=>{ev.push(...vlq(d),...bytes)};
 push(0,0xFF,0x51,3,(mpq>>16)&255,(mpq>>8)&255,mpq&255);
 ch.forEach(c=>{const notes=c.iv.map(iv=>60+c.root+iv);
  notes.forEach((n,i)=>push(i?0:0,0x90,n,90));push(0,0x99,36,100);push(0,0x91,36+c.bass,100);
  notes.forEach((n,i)=>push(i?0:480,0x80,n,0));push(0,0x89,36,0);push(0,0x81,36+c.bass,0)});
 push(0,0xFF,0x2F,0);
 const trk=ev;const head=[0x4D,0x54,0x68,0x64,0,0,0,6,0,1,0,1,0x01,0xE0,0x4D,0x54,0x72,0x6B,
  (trk.length>>24)&255,(trk.length>>16)&255,(trk.length>>8)&255,trk.length&255];
 const blob=new Blob([new Uint8Array([...head,...trk])],{type:'audio/midi'});
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);
 a.download='garage-'+(cur?cur[0].toLowerCase().replace(/[^a-z0-9]+/g,'-'):'giro')+'.mid';a.click();
 msg('File MIDI scaricato: giro '+(cur?cur[0]:'')+' a '+bpm+' BPM (piano + basso + cassa).');
}
function init(){
 $('garsearch').oninput=search;
 $('garbpm').oninput=e=>{$('garbpmv').textContent=e.target.value};
 $('garchords').oninput=()=>{lessonIdx=0;renderTracks();renderLesson()};
 $('garplay').onclick=playBand;$('garstop').onclick=stopBand;
 $('garmic').onclick=micStart;$('garrec').onclick=toggleRec;
 $('garseqplay').onclick=toggleSeq;$('garmidi').onclick=exportMidi;
 $('garwav').onclick=()=>{applyToBand();renderBaseWav()};
 $('gartovideo').onclick=()=>{applyToBand();document.getElementById('strumenti').scrollIntoView({behavior:'smooth'});
  msg('Base messa nel progetto video: accordi e BPM copiati in Campionatura. Carica il video e tocca Anteprima completa.')};
 document.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>noteOn(+b.dataset.key));
 document.querySelectorAll('[data-drum]').forEach(b=>b.onclick=()=>drumOn(+b.dataset.drum));
 renderTracks();renderSeq();renderLesson();
 fetch('garage-songs.json?v=20261229-1856').then(r=>r.json()).then(d=>{SONGS=d;search();
  const h=SONGS.find(s=>s[0]==='Heroes');if(h)pick(h);
  msg('Garage pronto: '+SONGS.length+' brani del canzoniere cercabili, ognuno con la sua band e la sua lezione. Heroes già caricata: tocca ▶ Play band.')})
 .catch(()=>msg('Elenco brani non caricato: ricarica la pagina con Ctrl+F5. Intanto puoi scrivere un giro a mano e suonare.'));
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
