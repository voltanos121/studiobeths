(() => {
  "use strict";
  const BUCKET = "studio-beth-gallery";
  const MIME = {"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
  const MAX = 8*1024*1024;
  const activeUrls = new WeakMap();
  const allowedImage = value => {
    const input=String(value||"").trim();
    if (!input) return "";
    if (/^assets\/[a-z0-9_./-]+$/i.test(input) && !input.includes("..")) return input;
    try { const u=new URL(input); if (u.protocol==="https:") return u.href; } catch (_) {}
    throw new Error("Informe um link HTTPS de imagem ou um arquivo local assets/ válido.");
  };
  function preview(editor, value, message) {
    const img=editor.querySelector('[data-media-preview]');
    const hint=editor.querySelector('[data-media-hint]');
    const previous=activeUrls.get(editor);
    if (previous) { URL.revokeObjectURL(previous); activeUrls.delete(editor); }
    if (!value) {img.hidden=true;img.removeAttribute("src");hint.textContent=message||"Nenhuma imagem selecionada.";return;}
    img.onerror=()=>{img.hidden=true;hint.textContent="Não foi possível exibir a prévia. Confira o endereço da imagem.";};
    img.onload=()=>{img.hidden=false;};
    img.src=value;
    hint.textContent=message||"Prévia da imagem selecionada";
  }
  function refresh(editor) {
    const selected=editor.querySelector('input[type="radio"]:checked')?.value||"file";
    const isFile=selected==="file";
    const filePanel=editor.querySelector('[data-mode="file"]');
    const urlPanel=editor.querySelector('[data-mode="url"]');
    filePanel.hidden=!isFile;
    urlPanel.hidden=isFile;
    const file=filePanel.querySelector('input[type="file"]').files[0];
    const url=urlPanel.querySelector('input[type="text"]').value.trim();
    if(isFile && file){
      const blob=URL.createObjectURL(file);preview(editor,blob,file.name);
      activeUrls.set(editor,blob);return;
    }
    // Mesmo sem arquivo novo, a URL já salva permanece visível na prévia.
    if(url){try{preview(editor,allowedImage(url),isFile?"Imagem atual; selecione um arquivo para substituir.":"Imagem informada pelo link.");}catch(e){preview(editor,"",e.message);} }
    else preview(editor,"",isFile?"Escolha um arquivo do dispositivo.":"Cole uma URL HTTPS de imagem.");
  }
  function init() {
    document.querySelectorAll('[data-media-editor]').forEach(editor=>{
      editor.querySelectorAll('input').forEach(input=>input.addEventListener(input.type==='text'?'input':'change',()=>refresh(editor)));
      refresh(editor);
    });
  }
  function reset(form){
    form.querySelectorAll('[data-media-editor]').forEach(editor=>refresh(editor));
  }
  function set(form,name,value){
    const editor=[...form.querySelectorAll('[data-media-editor]')].find(x=>x.dataset.mediaEditor===name);
    if(!editor)return;
    const input=editor.querySelector('input[name="'+name+'"]');
    if(input)input.value=value||"";
    editor.querySelector('input[type="file"]').value="";
    editor.querySelector('input[type="radio"][value="url"]').checked=!!value;
    editor.querySelector('input[type="radio"][value="file"]').checked=!value;
    refresh(editor);
  }
  async function resolve(form,name,scope,db,{required=false}={}){
    const editor=[...form.querySelectorAll('[data-media-editor]')].find(x=>x.dataset.mediaEditor===name);
    if(!editor)throw new Error("Campo de imagem não encontrado: "+name);
    const chosen=editor.querySelector('input[type="radio"]:checked')?.value||"file";
    const text=editor.querySelector('input[name="'+name+'"]')?.value.trim()||"";
    const file=editor.querySelector('input[type="file"]')?.files[0];
    if(chosen==="file"&&file){
      if(!MIME[file.type] || file.size>MAX || file.size===0) throw new Error("Escolha uma imagem JPG, PNG ou WEBP de até 8 MB.");
      const bytes=new Uint8Array(16);crypto.getRandomValues(bytes);
      const fileId=Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
      const path=`${scope}/${fileId}.${MIME[file.type]}`;
      const {data,error}=await db.storage.from(BUCKET).upload(path,file,{upsert:false,contentType:file.type,cacheControl:"3600"});
      if(error)throw new Error("Não foi possível enviar a imagem ao Supabase Storage: "+error.message+". Verifique o bucket "+BUCKET+" e suas políticas.");
      const url=db.storage.from(BUCKET).getPublicUrl(data.path).data.publicUrl;
      return {url,path};
    }
    const url=allowedImage(text);
    if(required&&!url)throw new Error("Selecione um arquivo ou informe um link de imagem.");
    return {url,path:null};
  }
  async function rollback(db,path){if(path){try{await db.storage.from(BUCKET).remove([path]);}catch(e){console.warn("Não foi possível limpar upload sem registro:",e);}}}
  window.BethMedia={init,reset,set,resolve,rollback,allowedImage};
})();
