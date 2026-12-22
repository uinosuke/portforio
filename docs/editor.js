/* Shared editor. Restrict pasted and published markup to text formatting. */
window.FieldEditor=(()=>{
 const categories={Strategy:'法人経営',Innovation:'事業革新',Solutions:'課題解決・業務改善',Stories:'現場の実話',Tools:'ツール・仕組み'};
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
 const blocks=s=>String(s||'').split(/\n\n+/).map(p=>'<p>'+esc(p).replace(/\n/g,'<br>')+'</p>').join('');
 function clean(raw){
   const t=document.createElement('template');
   t.innerHTML=raw;
   const visit=n=>{
     if(n.nodeType===3)return esc(n.data);
     if(n.nodeType!==1)return '';
     const tag=n.localName;
     if(/^(style|script|iframe|object|svg|math|template|form)$/i.test(tag))return '';
     const text=Array.from(n.childNodes,visit).join('');
     if(tag==='br'||tag==='hr')return '<'+tag+'>';
     if(tag==='a'&&/^https?:\/\/[^\s]+$/i.test(n.getAttribute('href')||''))return '<a rel="noopener noreferrer" target="_blank" href="'+esc(n.getAttribute('href'))+'">'+text+'</a>';
     return /^(p|b|strong|i|u|em|s|ul|ol|li|h[1-6]|blockquote|div|pre|code|table|thead|tbody|tr|th|td|small|section|article|dl|dt|dd)$/.test(tag)?'<'+tag+'>'+text+'</'+tag+'>':text;
   };
   return Array.from(t.content.childNodes,visit).join('');
 }
 // The outline exists only in reading views. It never enters article HTML,
 // text, word counts or the hash used by the site's router.
 function outline(body){
   const heads=[...body.querySelectorAll(':scope > h2')].filter(h=>h.textContent.trim());
   if(heads.length<2)return;
   const box=document.createElement('details');
   box.className='jr-outline';
   box.open=true;
   const summary=document.createElement('summary');
   summary.textContent='目次';
   box.append(summary);
   for(const [i,h] of heads.entries()){
     add(h,i+1);
     for(let next=h.nextElementSibling;next&&next.localName!=='h2';next=next.nextElementSibling){
       if(next.localName==='h3'&&next.textContent.trim())add(next);
     }
   }
   function add(heading,index){
     const button=document.createElement('button');
     button.type='button';
     if(index){
       const number=document.createElement('span');
       number.textContent=String(index);
       button.append(number);
     }else button.className='jr-sub';
     button.append(document.createTextNode(heading.textContent.trim()));
     button.onclick=()=>{
       heading.tabIndex=-1;
       heading.focus({preventScroll:true});
       heading.scrollIntoView({block:'start'});
     };
     box.append(button);
   }
   heads[0].before(box);
 }
 function mount(host,initial,api){
   const page=!!api.fixed;
   const choices=[...new Set([...(api.restrictCategories?[]:Object.keys(categories)),...(api.categories||[]),initial.category].filter(Boolean))];
   let image=initial.image||'',ai=!!initial.ai,preview=false;
   const tools=[['undo','↶','元に戻す'],['redo','↷','やり直す'],['bold','𝗕','太字'],['italic','𝑰','斜体'],['underline','U̲','下線'],['insertUnorderedList','☷','箇条書き'],['insertOrderedList','1.','番号付きリスト'],['formatBlock','❞','引用'],['createLink','🔗','リンク']];
   host.classList.add('fe');
   host.classList.remove('fe-preview');
   host.innerHTML='<div class="fe-top"><button data-act="back">← 戻る</button><span class="fe-state" role="status"></span></div>'+
     '<div class="fe-actions"><h1>'+esc(api.heading)+'</h1><button data-act="preview">プレビュー</button>'+
     (api.save?'<button data-act="save">下書き保存</button>':'')+'<button class="fe-main" data-act="post">'+esc(api.postLabel||(page?'変更を保存':'投稿する'))+'</button></div>'+
     '<div class="fe-layout '+(page?'fixed':'')+'"><div class="fe-card"><div class="fe-tools"><select aria-label="書式"><option value="p">本文</option><option value="h2">大見出し（H2）</option><option value="h3">小見出し（H3）</option></select>'+
      tools.map(([cmd,s,label])=>'<button data-cmd="'+cmd+'" title="'+label+'" aria-label="'+label+'">'+s+'</button>').join('')+'</div>'+
      '<div class="fe-paper">'+(page?'':'<textarea class="fe-title" maxlength="200" rows="2" placeholder="記事のタイトル（H1）" aria-label="タイトル"></textarea><figure hidden><img alt=""></figure>')+
      '<div class="fe-body" role="textbox" aria-label="本文" contenteditable="true"></div></div></div>'+
      (page?'':'<aside class="fe-card fe-side"><strong>記事の設定</strong><label>カテゴリー<select class="fe-cat">'+choices.map(c=>'<option value="'+esc(c)+'">'+esc(c)+(Object.hasOwn(categories,c)?'（'+categories[c]+'）':'')+'</option>').join('')+'</select></label>'+
      '<label>先頭の画像・サムネイル<img class="fe-thumb" alt="" hidden></label><small>転載許可や利用条件を確認した画像を選択。本文と一覧で同じ1枚を使う。</small><input type="file" accept="image/jpeg,image/png,image/webp" hidden>'+
      '<button data-act="choose">画像を選ぶ</button>'+(api.generate?'<button data-act="generate">AIで1枚作る</button>':'')+'<button data-act="remove">画像を外す</button>'+
      (api.autoSummary?'':'<label>一覧の概要<textarea class="fe-summary" rows="4" maxlength="500"></textarea></label>')+
      '<label>タグ（カンマ区切り）<input class="fe-tags" maxlength="200"></label><label>出典のURL<input type="url" class="fe-url" placeholder="https://"></label>'+
      (api.extra||'')+'</aside>')+'</div>';
   const $=s=>host.querySelector(s),body=$('.fe-body'),status=$('.fe-state');
   // The two existing pages already have site-specific markup. Preserve their
   // layout when editing text. New posts always use the article allowlist.
   if(page)body.replaceChildren(...Array.from(api.pageNode.childNodes,n=>n.cloneNode(true)));
   else body.innerHTML=clean(initial.html||blocks(initial.body));
   body.ondrop=e=>e.preventDefault();
   body.onpaste=e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))};
   function setImage(value,generated=false){
     image=value;ai=generated;
     $('figure').hidden=!image;
     $('.fe-thumb').hidden=!image;
     $('[data-act=remove]').hidden=!image;
     for(const img of host.querySelectorAll('img'))if(image)img.src=image;else img.removeAttribute('src');
   }
   let reading,previewText,previewTitle;
   function value(){
     if(page)return {html:body.innerHTML};
     const html=clean(body.innerHTML);
     return {html,body:reading?previewText:body.innerText.trim(),title:$('.fe-title').value.trim(),summary:api.autoSummary?(initial.summary||''):$('.fe-summary').value.trim(),
       category:$('.fe-cat').value,tags:$('.fe-tags').value.trim(),source:$('.fe-url').value.trim(),image,ai};
   }
   if(!page){
     for(const key of ['title','tags'])$('.fe-'+key).value=initial[key]||'';
     if(!api.autoSummary)$('.fe-summary').value=initial.summary||'';
     $('.fe-cat').value=initial.category||choices[0];
     $('.fe-url').value=initial.source||'';$('.fe-url').readOnly=!!api.lockSource;
     setImage(image,ai);
     $('input[type=file]').onchange=async e=>{
       const f=e.target.files[0];if(!f)return;
       try {
         if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>16000000)throw Error('16MB以内のJPEG・PNG・WebPを選んで');
         const bmp=await createImageBitmap(f),c=document.createElement('canvas'),scale=Math.min(1,1200/Math.max(bmp.width,bmp.height));
         c.width=bmp.width*scale;c.height=bmp.height*scale;
         const ctx=c.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(bmp,0,0,c.width,c.height);bmp.close();
         const jpg=c.toDataURL('image/jpeg',.82);
         if(jpg.length>950000)throw Error('もう少し小さい画像を選んで');
         setImage(jpg);status.textContent='画像を変更した';
       }catch(err){status.textContent=err.message}
       e.target.value='';
     };
   }
   $('.fe-tools').onmousedown=e=>{if(e.target.closest('button'))e.preventDefault()};
   $('.fe-tools select').onchange=e=>{body.focus();document.execCommand('formatBlock',false,e.target.value);e.target.value='p'};
   let busy=false;
   host.onclick=async e=>{
     const b=e.target.closest('button');if(!b||busy)return;
     if(b.dataset.cmd){
       let param='blockquote';
       if(b.dataset.cmd==='createLink'){
         param=prompt('リンク先のURL','https://');
         if(!/^https?:\/\/\S+$/i.test(param||''))return;
       }
       body.focus();document.execCommand(b.dataset.cmd,false,param);return;
     }
     const act=b.dataset.act;
     if(act==='preview'){
       preview=!preview;host.classList.toggle('fe-preview',preview);
       body.contentEditable=String(!preview);if(!page)$('.fe-title').readOnly=preview;
       if(!page&&preview){
         previewText=body.innerText.trim();
         reading=document.createElement('div');
         reading.className='fe-body jr-reading';
         reading.innerHTML=clean(body.innerHTML);
         outline(reading);
         previewTitle=document.createElement('h1');
         previewTitle.className='jr-preview-title';
         previewTitle.textContent=$('.fe-title').value;
         $('.fe-title').hidden=true;
         $('.fe-title').after(previewTitle);
         body.hidden=true;
         body.after(reading);
       }else if(reading){
         reading.remove();reading=null;body.hidden=false;
         previewTitle.remove();$('.fe-title').hidden=false;
       }
       b.textContent=preview?'編集に戻る':'プレビュー';return;
     }
     if(act==='choose')return $('input[type=file]').click();
     if(act==='remove')return setImage('');
     const draft=value();
     if(!api[act])return;
     if(act==='post'&&!page&&(!draft.title||!draft.body||(draft.source&&!/^https:\/\/\S+$/i.test(draft.source)))){
       status.textContent='タイトル、本文、出典のURLを確認して';return;
     }
     try{
       busy=true;b.disabled=true;status.textContent='処理中…';
       const result=await api[act](draft);
       if(act==='generate'&&result){setImage(result,true);status.textContent='AI画像を追加した'}
       else status.textContent=result||'';
     }catch(err){status.textContent=err.message}
     finally{b.disabled=false;busy=false}
   };
   return {value,setImage};
 }
 return {mount,clean,esc,blocks,categories,outline};
})();
