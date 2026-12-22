const Journal=(()=>{
 const NAME='福トピ', BASE='/journal-api';
 const {esc,clean,blocks,categories}=FieldEditor;
 const el=id=>document.getElementById(id),root=el('view-journal'),editor=el('view-editor');
 const boxes=['gallery','recent'].map(v=>{
   const box=document.createElement('div');box.className='jr-matches';
   el('view-'+v).querySelector('.view-header').after(box);return box;
 });
 document.querySelectorAll('[data-journal-name]').forEach(x=>x.textContent=NAME);
 let loading,posts,version=0,loaded=0;
 async function load(){
   if(loading&&loaded&&Date.now()-loaded>30000)loading=null;
   if(!loading)loading=fetch(BASE+'/feed',{cache:'no-store'}).then(async r=>{
     if(!r.ok)throw Error('記事を読み込めなかった');
     const rows=await r.json();
     if(!Array.isArray(rows))throw Error('記事の接続先を確認して');
     loaded=Date.now();return posts=rows;
   }).catch(e=>{loading=null;throw e});
   return loading;
 }
 const filter=(rows,query)=>rows.filter(p=>normalizeSearchText(query).split(' ').every(w=>normalizeSearchText([p.title,p.category,p.tags,p.summary]).includes(w)));
 function thumb(p){
   return p.hasImage?'<img loading="lazy" alt="" src="'+esc(BASE+'/images/'+encodeURIComponent(p.id))+'">':'<span class="jr-placeholder">'+esc(p.category)+'</span>';
 }
 function card(p,wide=false){
   return '<a class="jr-card '+(wide?'jr-wide':'')+'" href="#journal/'+encodeURIComponent(p.id)+'">'+
     '<div class="jr-photo">'+thumb(p)+'</div><div class="jr-text"><small><b>'+esc(wide?p.category:(String(p.tags||'').split(/[,、，]/)[0]||p.category))+'</b>'+esc(p.created.slice(0,10).replaceAll('-','.'))+'</small>'+
     '<h3>'+esc(p.title)+'</h3><p>'+esc(p.summary)+'</p></div>'+(wide?'<span class="jr-arrow">→</span>':'')+'</a>';
 }
 const compact=matchMedia('(max-width:768px)');
 let selected='',limit=3,previousQuery='',suggestions=[];
 function related(post,rows){
   const tags=p=>new Set(String(p.tags||'').split(/[,、，]/).map(normalizeSearchText).filter(Boolean));
   const terms=p=>new Set(normalizeSearchText(p.title).match(/[一-龯々]{2,}|[ァ-ヶー]{3,}|[a-z]{3,}/g)||[]);
   const shared=(a,b)=>[...a].filter(word=>b.has(word)).length;
   const keys=tags(post),words=terms(post);
   // The feed is newest first. Preserve that order when scores tie.
   return rows.filter(p=>p.id!==post.id)
     .map(p=>({p,score:(p.category===post.category?4:0)+3*shared(keys,tags(p))+2*shared(words,terms(p))}))
     .filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,3).map(x=>x.p);
 }
 function renderRelated(){
   root.querySelector('.jr-related')?.remove();
   if(!suggestions.length||!root.querySelector('.jr-detail'))return;
   root.insertAdjacentHTML('beforeend','<section class="jr-related" aria-labelledby="jr-next"><div class="jr-heading"><h2 id="jr-next">関連記事</h2></div><div class="jr-grid">'+suggestions.slice(0,compact.matches?2:3).map(p=>card(p)).join('')+'</div></section>');
 }
 compact.addEventListener('change',()=>{
   if(currentView==='journal'&&location.hash==='#journal'&&posts)listing(selected,getCurrentKeyword());
   else if(currentView==='journal')renderRelated();
 });
 function listing(active='',keyword=''){
   if(keyword!==previousQuery){active='';limit=3;previousQuery=keyword}
   const phone=compact.matches;
   const matches=filter(posts,keyword);
   const names=[...new Set(matches.map(x=>x.category))];
   if(phone&&names.length===1)active='';
   selected=active=names.includes(active)?active:'';
   let visible=active?matches.filter(x=>x.category===active):matches;
   const section=(name,arr,wide=false)=>'<section><div class="jr-heading"><h2>'+esc(name)+'</h2><span>'+esc(Object.hasOwn(categories,name)?categories[name]:'')+'</span>'+
      (!wide&&!active?'<button data-cat="'+esc(name)+'">もっと見る　→</button>':'')+'</div><div class="'+(wide?'jr-list':'jr-grid')+'">'+arr.map(p=>card(p,wide)).join('')+'</div></section>';
   const newest=phone?visible.slice(0,limit):!active&&!keyword?visible.slice(0,2):[];
   const rest=visible.slice(newest.length);
   root.innerHTML='<div class="view-header"><div><span class="view-eyebrow">FIELD NOTES</span><h1>'+esc(NAME)+'</h1><p>となりの福祉、のぞいてみよう。</p></div><div class="jr-admin-tools"><button class="admin-only" id="jr-admin">記事を管理</button><button class="admin-only journal-edit" id="jr-new">＋ 記事を投稿する</button></div></div>'+
     (keyword?'<button id="jr-clear">「'+esc(keyword)+'」の検索を解除 ×</button>':'')+
     '<div class="jr-pills" role="group" aria-label="カテゴリー">'+['',...names].map(n=>'<button data-cat="'+esc(n)+'" aria-pressed="'+(active===n)+'" class="'+(active===n?'picked':'')+'">'+esc(n||'すべて')+'</button>').join('')+'</div>'+
     (newest.length?section(active||(keyword?'検索結果':'新着記事'),newest,true):'')+
     (phone?(rest.length?'<button id="jr-more">もっと見る　↓</button>':''):
       [...new Set(rest.map(p=>p.category))].map(n=>{const group=rest.filter(x=>x.category===n);return section(n,active?group:group.slice(0,4))}).join(''))+
     (visible.length?'':'<p class="jr-empty" role="status">'+(keyword?'条件に合う記事が見つかりませんでした':'準備中。')+'</p>');
   root.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{limit=3;listing(b.dataset.cat,keyword);window.scrollTo(0,0)});
   if(keyword)el('jr-clear').onclick=()=>{mobileSearchInput.value=searchInput.value='';searchClear.style.display='none';listing()};
   const more=el('jr-more');
   if(more)more.onclick=()=>{
     const next=visible.slice(limit,limit+3);
     const list=root.querySelector('.jr-list');
     list.insertAdjacentHTML('beforeend',next.map(p=>card(p,true)).join(''));
     list.children[limit].focus({preventScroll:true});
     limit+=3;
     if(limit>=visible.length)more.remove();
   };
   el('jr-new').onclick=write;
   el('jr-admin').onclick=()=>location.hash='journal/manage';
 }
 async function adminRequest(path,method='GET',data){
   const res=await manage('/articles'+path,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
   if(!res.ok)throw Error(res.status===401?'ログインし直して':res.status===409?'別の画面で変更されたか、出典が重複している。記事を開き直して確認して':'記事を処理できなかった。通信と入力内容を確認して');
   return res.json();
 }
 async function management(n){
   if(!adminMode){root.innerHTML='<a href="#journal">← 福トピに戻る</a>';return}
   const rows=await adminRequest('');
   if(n!==version||!adminMode||location.hash!=='#journal/manage')return;
   root.innerHTML='<a href="#journal">← 福トピに戻る</a><div class="jr-heading"><h2>記事を管理</h2></div>'+
    (rows.length?'':'<p class="jr-empty">まだ記事はない</p>')+
    rows.map(a=>'<div class="jr-admin-row"><div><small>'+(a.visible?'公開中':'非公開')+'　'+esc(a.created.slice(0,10))+'　'+esc(a.category)+'</small><strong>'+esc(a.title)+'</strong></div><button>編集</button><button>'+(a.visible?'非公開にする':'再公開する')+'</button></div>').join('');
   root.querySelectorAll('.jr-admin-row').forEach((node,i)=>{
     const a=rows[i],path='/'+a.id,[edit,toggle]=node.querySelectorAll('button');
     if(!a.visible){
       const remove=document.createElement('button');
       remove.textContent='完全に削除';
       remove.style.color='var(--primary)';
       node.append(remove);
       remove.onclick=async()=>{
         if(!requireAdminToken()||!confirm('「'+a.title+'」を完全に削除しますか？\n\n本文、画像、出典を福トピから削除します。この操作は元に戻せません。'))return;
         remove.disabled=toggle.disabled=edit.disabled=true;
         try{
           await adminRequest(path,'DELETE',{revision:a.revision,confirm:a.id});
           loading=null;boxes.forEach(b=>b.replaceChildren());
           if(location.hash==='#journal/manage')await show();
         }catch(e){alert(e.message)}finally{remove.disabled=toggle.disabled=edit.disabled=false}
       };
     }
     edit.onclick=async()=>{
       try{
         const item=await adminRequest(path);
         if(n!==version||location.hash!=='#journal/manage'||!adminMode)return;
         open(item,{heading:item.visible?'公開中の記事を編集':'非公開の記事を編集',categories:rows.map(p=>p.category),postLabel:'変更を保存',
           back:()=>leave('journal/manage'),post:async v=>{
             if(!requireAdminToken()||!confirm(item.visible?'公開中の記事を更新する？':'非公開のまま保存する？'))return;
             await adminRequest(path,'PUT',{...v,revision:item.revision});
             loading=null;leave('journal/manage');
           }});
       }catch(e){alert(e.message)}
     };
     toggle.onclick=async()=>{
       if(!confirm('「'+a.title+'」を'+toggle.textContent+'？'))return;
       toggle.disabled=true;
       try{
         await adminRequest(path,'PATCH',{revision:a.revision,visible:!a.visible});
         loading=null;boxes.forEach(b=>b.replaceChildren());
         if(location.hash==='#journal/manage')await show();
       }catch(e){alert(e.message)}finally{toggle.disabled=false}
     };
   });
 }
 async function show(){
   const n=++version;
   suggestions=[];
   root.textContent='記事を読み込み中…';
   const id=location.hash.split('/')[1];
   try{
     if(id==='manage')return await management(n);
     if(id){
       const r=await fetch(BASE+'/feed/'+encodeURIComponent(id));
       if(!r.ok)throw Error('記事が見つからなかった');
       const post=await r.json();
       if(version!==n)return;
       root.innerHTML='<article class="jr-detail"><a href="#journal">← '+esc(NAME)+'に戻る</a><p>'+esc(post.category)+'　'+esc(post.created.slice(0,10))+'</p><h1>'+esc(post.title)+'</h1>'+
        (post.hasImage?'<figure>'+thumb(post)+'</figure>':'')+
        '<div class="fe-body">'+clean(post.html||blocks(post.body))+'</div>'+
        (/^https:\/\/\S+$/.test(post.source)?'<a rel="noopener noreferrer" target="_blank" href="'+esc(post.source)+'">出典を読む ↗</a>':'')+'</article>';
       FieldEditor.outline(root.querySelector('.jr-detail .fe-body'));
       if(currentView==='journal'&&location.hash==='#journal/'+post.id)Analytics.article(post.id);
       load().then(rows=>{
          if(n!==version||currentView!=='journal')return;
          suggestions=related(post,rows);
          renderRelated();
       }).catch(()=>{}); // Keep the article readable even if the feed is down.
       return;
     }
     await load();if(version===n)listing(selected,getCurrentKeyword());
   }catch(err){if(version===n)root.textContent='記事を読み込めなかった。しばらくしてからもう一度開いて。'}
 }
 async function search(keyword){
   if(currentView==='journal'){
     if(location.hash!=='#journal')location.hash='#journal';else show();
     return;
   }
   filterWorks(keyword);
   boxes.forEach(b=>b.replaceChildren());
   const n=++version;
   if(!keyword.trim())return;
   try{
     const matches=filter(await load(),keyword);
     if(n!==version||keyword!==getCurrentKeyword()||!matches.length)return;
     boxes.forEach(b=>{b.innerHTML='<a href="#journal">'+esc(NAME)+'　関連記事 '+matches.length+'件 →</a>'+matches.slice(0,3).map(p=>'<a href="#journal/'+encodeURIComponent(p.id)+'">'+esc(p.title)+'</a>').join('')});
   }catch{}
 }
 function leave(to){editor.replaceChildren();editor.onclick=null;location.hash=to}
 function open(draft,api){
   if(!adminMode||!requireAdminToken())return;
   editor.className='view hidden';
   FieldEditor.mount(editor,draft,api);
   location.hash='editor';
 }
 function editPage(type){
   const node=el(type+'-content'),name=type==='about'?'ABOUT':'制作について';
   if(!node.dataset.ready){alert('本文を読み込んでからもう一度試して');return}
   open({},{fixed:true,pageNode:node,heading:name+'を編集',back:()=>leave(type),
     post:async v=>{
       if(!requireAdminToken())return 'ログイン後にもう一度保存して';
       if(!confirm(name+'の本文を更新する？'))return;
       const r=await manage(type==='about'?'/about':'/works-info',{method:'PUT',headers:{'Content-Type':'text/html'},body:v.html});
       if(!r.ok)throw Error('保存できなかった');
       node.innerHTML=v.html;leave(type);
     }});
 }
 let draft=null;
 function write(){
   const article=draft||{category:'Innovation',id:crypto.randomUUID()};
   const store=v=>{draft={...v,id:article.id};return 'このタブに一時保存した'};
   open(article,{heading:'記事を編集',categories:posts.map(p=>p.category),save:store,back:v=>{store(v);leave('journal')},
     post:async v=>{
       if(!requireAdminToken())return 'ログイン後にもう一度投稿して';
       if(!confirm('「'+v.title+'」を一般公開する？'))return;
       const r=await manage('/articles',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...v,id:article.id})});
       if(!r.ok)throw Error(r.status===401?'ログインし直して':'投稿できなかった。接続設定と出典の重複を確認して');
       const result=await r.json();
       loading=null;draft=null;leave('journal/'+result.id);
     }});
 }
 function reset(discard){
   if(discard){draft=null;editor.replaceChildren();editor.onclick=null;if(currentView==='editor')location.hash='journal'}
   if(location.hash==='#journal/manage'||root.querySelector('.jr-admin-row')){
     version++;root.replaceChildren();
     if(location.hash==='#journal/manage')location.hash='journal';
   }
 }
 return {show,search,editPage,reset};
})();
