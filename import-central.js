"use strict";
/* E077: modal principal com navegacao hierarquica e importacao dual CSV/XLSX. */
window.FacchiniCentralImport = (() => {
  const $=id=>document.getElementById(id);
  function showKind(kind){
    const dialog=$('e010ImportDialog');if(!dialog)return;
    if(!dialog.open)dialog.showModal();
    const master=kind==='master';
    $('e075ImportChooser').hidden=true;
    $('e075ProductionImportView').hidden=master;
    $('e075ProductionImportFooter').hidden=master;
    $('e031MasterImportDialog').hidden=!master;
    dialog.dataset.e075Kind=master?'master':'production';
    dialog.scrollTop=0;
    if(master)$('e031ImportTitle')?.focus?.({preventScroll:true});
  }
  function showHome(focusOption=false){
    const lastKind=$('e010ImportDialog')?.dataset.e075Kind;
    if(lastKind==='production')window.FacchiniE010?.resetImportSelection?.();
    if(lastKind==='master')window.FacchiniProcessMaster?.resetImportSelection?.();
    const dialog=$('e010ImportDialog');if(!dialog)return;
    $('e075ImportChooser').hidden=false;
    $('e075ProductionImportView').hidden=true;
    $('e075ProductionImportFooter').hidden=true;
    $('e031MasterImportDialog').hidden=true;
    const allowed=window.FacchiniProcessMaster?.permitted?.()===true;
    for(const button of dialog.querySelectorAll('[data-e075-import]')){
      const master=button.dataset.e075Import!=='production';
      button.disabled=master&&!allowed;
      button.title=master&&!allowed?'Requer perfil Engenharia de Processos.':'';
    }
    $('e075ImportRoleNote').hidden=allowed;
    dialog.dataset.e075Kind='home';
    dialog.scrollTop=0;
    if(focusOption&&dialog.open){
      const kind=dialog.dataset.e077SelectedKind||'production';
      const choice=dialog.querySelector('[data-e075-import="'+kind+'"]');
      (choice&&!choice.disabled?choice:dialog.querySelector('[data-e075-import]:not(:disabled)'))?.focus?.({preventScroll:true});
    }
  }
  function parseCsv(source){
    const text=String(source??'').replace(/^\uFEFF/,'');
    if(!text.trim())throw Error('O CSV está vazio.');
    let inHeaderQuote=false,commaCount=0,semicolonCount=0;
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(ch==='"'){
        if(inHeaderQuote&&text[i+1]==='"'){i++;continue;}
        inHeaderQuote=!inHeaderQuote;
      } else if(!inHeaderQuote&&(ch==='\n'||ch==='\r'))break;
      else if(!inHeaderQuote&&ch===',')commaCount++;
      else if(!inHeaderQuote&&ch===';')semicolonCount++;
    }
    const separator=semicolonCount>=commaCount?';':',';
    const table=[];let row=[],value='',mode='start';
    const field=()=>{row.push(value);value='';mode='start';};
    const line=()=>{field();if(row.some(cell=>cell.trim()))table.push(row);row=[];
      if(table.length>6001)throw Error('Limite de 6.000 registros por importação.');};
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(mode==='quoted'){
        if(ch==='"'){
          if(text[i+1]==='"'){value+='"';i++;}else mode='afterQuote';
        }else value+=ch;
      }else if(ch===separator){field();}
      else if(ch==='\n'||ch==='\r'){
        if(ch==='\r'&&text[i+1]==='\n')i++;
        line();
      }else if(mode==='afterQuote'){
        if(ch!==' '&&ch!=='\t')throw Error('CSV malformado: texto após aspas fechadas.');
      }else if(ch==='"'){
        if(mode!=='start')throw Error('CSV malformado: aspas dentro de campo sem delimitação.');
        mode='quoted';
      }else {value+=ch;mode='unquoted';}
    }
    if(mode==='quoted')throw Error('CSV malformado: campo com aspas não fechadas.');
    if(value!==''||row.length)line();
    return table;
  }
  function init(){
    // Capture Escape before the browser's native dialog close watcher. In Chromium,
    // cancel.preventDefault alone may stop working after several nested views.
    document.addEventListener('keydown',event=>{
      const dialog=$('e010ImportDialog');
      if(event.key!=='Escape'||event.isComposing||!dialog?.open||dialog.dataset.e075Kind==='home')return;
      // Do not steal Escape from another open modal if one was placed above this dialog.
      if([...document.querySelectorAll('dialog[open]')].some(node=>node!==dialog&&!dialog.contains(node)))return;
      event.preventDefault();
      event.stopImmediatePropagation();
      showHome(true);
    },true);
    $('e010ImportDialog')?.addEventListener('cancel',event=>{
      const dialog=$('e010ImportDialog');
      if(dialog.dataset.e075Kind==='home')return; // Apenas a tela inicial pode fechar com ESC.
      event.preventDefault();
      showHome(true);
    });
    $('e010ImportDialog')?.addEventListener('close',showHome);
    $('e075ImportChooser')?.addEventListener('click',event=>{
      const button=event.target.closest('[data-e075-import]');
      if(!button||button.disabled)return;
      const kind=button.dataset.e075Import;
      $('e010ImportDialog').dataset.e077SelectedKind=kind;
      if(kind==='production')showKind('production');
      else if(window.FacchiniProcessMaster?.permitted?.())window.FacchiniProcessMaster.openImport(kind);
    });
    showHome();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  return {showHome,showKind,parseCsv};
})();
