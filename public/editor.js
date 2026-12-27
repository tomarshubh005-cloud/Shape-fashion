import { categories, designs as originalDesigns } from './catalog.js';

const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const homeFields = [
  ['heroLead','Hero heading'],['heroAccent','Highlighted heading'],['heroText','Hero description',true],
  ['founder','Founder name'],['studioTitle','Studio section heading'],['studioText','Studio introduction',true],
  ['studioMore','Studio additional text',true]
];
const localImage = file => '/images/enhanced/'+file.replace(/\.png$/i,'.jpg');
const makeId = prefix => prefix+'-'+crypto.randomUUID().slice(0,12);
const field = (label,key,value,large=false,max=120,type='text') => {
  const attrs=' data-field="'+key+'" maxlength="'+max+'"';
  return '<label class="field">'+label+(large
    ? '<textarea rows="4"'+attrs+'>'+escapeHTML(value)+'</textarea>'
    : '<input type="'+type+'"'+attrs+' value="'+escapeHTML(value)+'">')+'</label>';
};

export function mountEditor(root,{api,token,toast}) {
  let draft, revision=0, dirty=false, busy=false, tab='home', sectionIndex=0, designIndex=0;
  let renderVersion=0, objectUrls=[], disposed=false;
  const auth=()=>({Authorization:'Bearer '+token});
  const request=(url,method,data)=>api(url,{method,headers:{...auth(),'Content-Type':'application/json'},body:JSON.stringify(data)});
  const find=selector=>root.querySelector(selector);
  const clearUrls=()=>{objectUrls.forEach(URL.revokeObjectURL);objectUrls=[];};
  const beforeUnload=e=>{if(dirty){e.preventDefault();e.returnValue='';}};
  window.addEventListener('beforeunload',beforeUnload);
  function message(value,error=false) {
    const el=find('.editor-message');
    if(el) {el.textContent=value;el.classList.toggle('error',error);}
  }
  function markDirty() {
    dirty=true;
    const el=find('.editor-state');
    if(el) el.textContent='Unsaved changes';
  }
  function imageChoices(selected,optional=false) {
    const images=[...new Set([...originalDesigns.map(d=>d.image),
      ...draft.designs.map(d=>d.image),...draft.sections.map(s=>s.image)].filter(Boolean))];
    return '<label class="field">Image<select data-field="image">'+
      (optional?'<option value="">No image</option>':'')+
      images.map(v=>'<option value="'+escapeHTML(v)+'" '+(v===selected?'selected':'')+'>'+
        escapeHTML(v.startsWith('/media/')?'Uploaded image '+v.slice(-8):v.replace(/\.png$/,''))+'</option>').join('')+
      '</select></label><label class="field editor-upload">Upload image <input type="file" data-upload accept="image/jpeg,image/png,image/webp"></label>'+
      '<div class="editor-preview">'+(selected?'<img data-preview="'+escapeHTML(selected)+'" alt="Selected image preview">':'')+'</div>';
  }
  async function previews(version) {
    for(const img of root.querySelectorAll('[data-preview]')) {
      const value=img.dataset.preview;
      if(!value.startsWith('/media/')) {img.src=localImage(value);continue;}
      try {
        const response=await fetch('/api/admin'+value,{headers:auth()});
        if(!response.ok) throw new Error('Image unavailable');
        const blob=await response.blob();
        if(version!==renderVersion || disposed) return;
        const url=URL.createObjectURL(blob);objectUrls.push(url);img.src=url;
      } catch {img.alt='Image preview unavailable';}
    }
  }
  function render() {
    if(disposed || !draft) return;
    const version=++renderVersion;
    clearUrls();
    let body='';
    if(tab==='home') {
      body='<h2>Homepage text</h2><p>Edit the introduction and studio story.</p><div class="editor-fields">'+
        homeFields.map(([k,label,large])=>field(label,k,draft.home[k],large,large?1500:120)).join('')+'</div>';
    } else if(tab==='sections') {
      const s=draft.sections[sectionIndex];
      body='<div class="editor-subhead"><h2>Homepage sections</h2><button class="button secondary" data-editor-action="add-section">Add section</button></div>'+
        '<p>Custom sections appear near the bottom of the homepage in the order shown.</p>'+
        (s?'<label class="field">Select section<select data-select-section>'+draft.sections.map((v,i)=>
          '<option value="'+i+'" '+(i===sectionIndex?'selected':'')+'>'+escapeHTML(v.title || 'Untitled section')+'</option>').join('')+
          '</select></label><div class="editor-fields">'+
          field('Section title','title',s.title)+field('Section text','text',s.text,true,3000)+
          '<label class="editor-check"><input type="checkbox" data-field="enabled" '+(s.enabled?'checked':'')+'> Show on homepage</label>'+
          imageChoices(s.image,true)+'</div><div class="editor-actions">'+
          '<button class="button secondary" data-editor-action="up" '+(sectionIndex===0?'disabled':'')+'>Move up</button>'+
          '<button class="button secondary" data-editor-action="down" '+(sectionIndex===draft.sections.length-1?'disabled':'')+'>Move down</button>'+
          '<button class="button secondary" data-editor-action="remove-section">Remove section</button></div>'
          :'<p class="empty">No custom sections yet. Add one to get started.</p>');
    } else {
      const d=draft.designs[designIndex];
      body='<div class="editor-subhead"><h2>Design catalogue</h2><button class="button secondary" data-editor-action="add-design">Add design</button></div>'+
        '<p>Update a design’s details, image or reference price.</p>'+
        (d?'<label class="field">Select design<select data-select-design>'+draft.designs.map((v,i)=>
          '<option value="'+i+'" '+(i===designIndex?'selected':'')+'>'+escapeHTML(v.name+' · '+v.id)+'</option>').join('')+
          '</select></label><div class="editor-fields">'+field('Design name','name',d.name)+
          '<label class="field">Category<select data-field="category">'+categories.map(c=>
            '<option value="'+c.id+'" '+(c.id===d.category?'selected':'')+'>'+escapeHTML(c.name)+'</option>').join('')+'</select></label>'+
          field('Description','detail',d.detail,true,1500)+
          '<label class="field">Reference price in ₹ (leave blank for consultation)<input type="number" min="0" max="1000000" data-field="extra" value="'+(d.extra ?? '')+'"></label>'+
          imageChoices(d.image)+'</div><div class="editor-actions"><button class="button secondary" data-editor-action="remove-design">Remove design</button></div>'
          :'<p class="empty">No designs yet. Add a design to get started.</p>');
    }
    root.innerHTML='<div class="website-editor"><div class="editor-top"><div><div class="eyebrow">Website management</div>'+
      '<h1 class="page-title">Studio dashboard</h1><p>Save changes as a draft, then publish when you are ready.</p></div>'+
      '<button class="button secondary" id="admin-logout">Sign out</button></div>'+
      '<div class="editor-tabs" aria-label="Website editor sections">'+
      [['home','Homepage'],['sections','Sections'],['designs','Designs'],['requests','Enquiries']].map(([id,label])=>
        '<button class="chip '+(tab===id?'active':'')+'" data-editor-tab="'+id+'" aria-pressed="'+(tab===id)+'">'+label+'</button>').join('')+
      '</div><div class="editor-panel">'+body+'</div>'+
      '<div class="editor-bottom"><span class="editor-state">'+(dirty?'Unsaved changes':'Draft loaded')+'</span>'+
      '<div class="editor-actions"><button class="button secondary" data-editor-action="reload">Reload draft</button>'+
      '<button class="button secondary" data-editor-action="save">Save draft</button>'+
      '<button class="button primary" data-editor-action="publish">Publish changes</button></div>'+
      '<p class="editor-message" role="status" aria-live="polite"></p></div></div>';
    previews(version);
  }
  function current() {
    return tab==='home'?draft.home:tab==='sections'?draft.sections[sectionIndex]:draft.designs[designIndex];
  }
  async function load() {
    busy=true;
    try {
      const data=await api('/api/admin/content',{headers:auth()});
      draft=data.draft;revision=data.revision;dirty=false;sectionIndex=0;designIndex=0;
      render();
    } catch(err) {
      root.innerHTML='<p class="error" role="alert">'+escapeHTML(err.message)+'</p><button class="button secondary" data-editor-action="retry">Retry</button><button class="button secondary" id="admin-logout">Sign out</button>';
    } finally {busy=false;}
  }
  async function save() {
    const data=await request('/api/admin/content','PATCH',{draft,revision});
    draft=data.draft;revision=data.revision;dirty=false;
  }
  function lock(value) {
    busy=value;
    const editor=find('.website-editor');
    if(editor) editor.inert=value;
  }
  async function upload(file) {
    if(!file) return;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>3*1024*1024) {
      message('Choose a JPEG, PNG or WebP image under 3 MB.',true);return;
    }
    const target=current();
    lock(true);message('Uploading image…');
    try {
      const data=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(String(reader.result).split(',')[1]);
        reader.onerror=()=>reject(new Error('Unable to read image.'));
        reader.readAsDataURL(file);
      });
      const result=await request('/api/admin/media','POST',{type:file.type,data});
      target.image=result.image;markDirty();render();message('Image uploaded. Save your draft to keep it.');
    } catch(err) {message(err.message,true);}
    finally {lock(false);}
  }
  function input(e) {
    const el=e.target;
    if(!draft || !el.dataset.field || !current()) return;
    const key=el.dataset.field;
    current()[key]=el.type==='checkbox'?el.checked:key==='extra'?(el.value===''?null:Number(el.value)):el.value;
    markDirty();
  }
  async function change(e) {
    const el=e.target;
    if(el.matches('[data-upload]')) {await upload(el.files[0]);return;}
    if(el.matches('[data-select-section]')) {sectionIndex=Number(el.value);render();return;}
    if(el.matches('[data-select-design]')) {designIndex=Number(el.value);render();return;}
    if(el.dataset.field==='image') {input(e);render();}
  }
  async function click(e) {
    if(busy) return;
    const t=e.target.closest('[data-editor-tab],[data-editor-action]');
    if(!t) return;
    if(t.dataset.editorTab) {
      if(t.dataset.editorTab==='requests') {
        root.dispatchEvent(new CustomEvent('editor-requests',{bubbles:true}));return;
      }
      tab=t.dataset.editorTab;render();return;
    }
    const action=t.dataset.editorAction;
    if(action==='retry') {await load();return;}
    if(!draft) return;
    if(action==='add-section') {
      if(draft.sections.length>=30) {message('The site can have up to 30 sections.',true);return;}
      draft.sections.push({id:makeId('section'),title:'New section',text:'',image:'',enabled:true});
      sectionIndex=draft.sections.length-1;
    } else if(action==='remove-section') {
      if(!confirm('Remove this section from the draft?')) return;
      draft.sections.splice(sectionIndex,1);sectionIndex=Math.max(0,sectionIndex-1);
    } else if(action==='up' || action==='down') {
      const next=sectionIndex+(action==='up'?-1:1);
      if(next<0 || next>=draft.sections.length) return;
      [draft.sections[sectionIndex],draft.sections[next]]=[draft.sections[next],draft.sections[sectionIndex]];
      sectionIndex=next;
    } else if(action==='add-design') {
      if(draft.designs.length>=300) {message('The site can have up to 300 designs.',true);return;}
      draft.designs.push({id:makeId('D'),name:'New design',category:'neck',detail:'',image:'round-boat.png',extra:null});
      designIndex=draft.designs.length-1;
    } else if(action==='remove-design') {
      if(!confirm('Remove this design from the draft?')) return;
      draft.designs.splice(designIndex,1);designIndex=Math.max(0,designIndex-1);
    } else if(action==='reload') {
      if(dirty && !confirm('Discard unsaved changes and reload the saved draft?')) return;
      await load();return;
    } else if(action==='save' || action==='publish') {
      if(action==='publish' && !confirm('Publish the current draft to the live website?')) return;
      lock(true);message(action==='save'?'Saving draft…':'Publishing…');
      try {
        if(dirty) await save();
        if(action==='publish') {
          await request('/api/admin/content/publish','POST',{revision});
          revision++;toast('Website changes published.');
        } else toast('Draft saved.');
        render();message(action==='publish'?'Published successfully. Refresh the website to see changes.':'Draft saved. Your live website is unchanged.');
      } catch(err) {message(err.message,true);}
      finally {lock(false);}
      return;
    } else return;
    markDirty();render();
  }
  root.addEventListener('input',input);
  root.addEventListener('change',change);
  root.addEventListener('click',click);
  root.innerHTML='<p role="status">Loading website editor…</p>';
  load();
  return {
    isDirty:()=>dirty,
    destroy:()=>{disposed=true;clearUrls();window.removeEventListener('beforeunload',beforeUnload);
      root.removeEventListener('input',input);root.removeEventListener('change',change);root.removeEventListener('click',click);}
  };
}
