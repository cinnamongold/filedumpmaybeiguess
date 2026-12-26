// ==UserScript==
// @name         Concepts Inventory Copier
// @namespace    https://github.com/cinnamongold/filedumpmaybeiguess/concepts-inventory-copier
// @version      2.5.0
// @description  Copy a compact Concepts inventory, just the changes, or a full timestamped recipe log.
// @match        https://conceptsgame.io/*
// @match        https://www.conceptsgame.io/*
// @run-at       document-idle
// @noframes
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.setClipboard
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @updateURL    https://raw.githubusercontent.com/cinnamongold/filedumpmaybeiguess/main/concepts-inventory-copier/concepts-inventory-copier.user.js
// @downloadURL  https://raw.githubusercontent.com/cinnamongold/filedumpmaybeiguess/main/concepts-inventory-copier/concepts-inventory-copier.user.js
// ==/UserScript==

(() => {
  'use strict';
  // A userscript may re-run after navigation; avoid duplicate listeners.
  if (globalThis.__cicUserscriptV25Installed) return;
  globalThis.__cicUserscriptV25Installed = true;
  GM_addStyle(`#cic-copy-inventory {
  display: block;
  margin: 8px auto 0;
  border: 1px solid #8290a355;
  border-radius: 8px;
  background: #8290a315;
  color: inherit;
  padding: 5px 11px;
  font: 600 12px/1.4 system-ui, sans-serif;
  cursor: pointer;
  transition: background 140ms, opacity 140ms;
}
#cic-copy-inventory:hover { background: #8290a330; }
#cic-copy-inventory:disabled { cursor: progress; opacity: .75; }
#cic-copy-inventory:focus-visible { outline: 2px solid #60a5fa; outline-offset: 2px; }
#cic-toast {
  position: fixed;
  left: 16px;
  bottom: 16px;
  z-index: 2147483647;
  max-width: min(360px, calc(100vw - 32px));
  padding: 12px 15px;
  border: 1px solid #64748b;
  border-radius: 12px;
  background: #16202d;
  color: #f1f5f9;
  box-shadow: 0 8px 32px #0005;
  font: 13px/1.5 system-ui, sans-serif;
  white-space: pre-wrap;
  pointer-events: none;
}
#cic-toast[data-level="complete"] { border-color: #22c55e; }
#cic-toast[data-level="partial"] { border-color: #eab308; }
#cic-toast[data-level="error"] { border-color: #f87171; }

#cic-controls { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 8px 0 0; }
#cic-controls #cic-copy-inventory, #cic-recipe-log { margin: 0; }
#cic-recipe-log {
  border: 1px solid #8290a355;
  border-radius: 8px;
  padding: 5px 9px;
  color: inherit;
  background: transparent;
  font: 600 12px/1.4 system-ui,sans-serif;
  cursor: pointer;
}
#cic-recipe-log:hover { background: #8290a330; }
#cic-recipe-dialog {
  position: fixed; inset: 0; margin: auto; width: min(500px, calc(100vw - 32px));
  padding: 20px; border: 1px solid #8290a355; border-radius: 14px;
  background: #18232f; color: #f4f6f8; box-shadow: 0 12px 50px #0007;
  font: 14px/1.5 system-ui,sans-serif;
}
#cic-recipe-dialog::backdrop { background: #0007; }
#cic-recipe-dialog h2 { font-size: 19px; font-weight: 700; margin: 0 0 6px; }
#cic-recipe-dialog p { color: #cbd5e1; margin: 0 0 12px; }
#cic-recipe-dialog textarea { box-sizing:border-box;width:100%;resize:vertical;padding:10px;border-radius:8px;border:1px solid #526377;background:#0f1720;color:#fff;font:13px/1.6 ui-monospace,monospace; }
#cic-recipe-dialog .cic-dialog-buttons { display:flex;justify-content:flex-end;gap:8px;margin-top:12px; }
#cic-recipe-dialog button { border:1px solid #526377;border-radius:8px;padding:7px 12px;background:#29394a;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer; }
#cic-recipe-dialog button:last-child { background:#60c4a7;color:#10251e;border-color:#60c4a7; }
#cic-recipe-dialog [role=status] { color:#fda4af; }

#sidebar [data-cic-viewport] {
  flex: none !important;
  height: var(--cic-height) !important;
  min-height: var(--cic-height) !important;
  max-height: var(--cic-height) !important;
  margin-bottom: calc(-1 * var(--cic-extra)) !important;
  clip-path: inset(0 0 var(--cic-extra) 0) !important;
  scroll-behavior: auto !important;
  overflow-anchor: none;
}
#cic-controls { flex-wrap:wrap; gap:4px; container-type:inline-size; width:100%; }
@container (max-width: 314px) {
  #cic-controls #cic-recipe-log { font-size:0; }
  #cic-controls #cic-recipe-log::after { content:attr(data-short); font:600 12px/1.4 system-ui,sans-serif; }
}
@container (max-width: 272px) {
  #cic-controls #cic-copy-inventory { font-size:0; }
  #cic-controls #cic-copy-inventory::after { content:attr(data-short); font:600 12px/1.4 system-ui,sans-serif; }
}
#cic-controls button { white-space:nowrap; padding:5px 7px; }
#cic-controls #cic-changes {
  border:1px solid #8290a355;
  border-radius:8px;
  background:transparent;
  color:inherit;
  font:600 12px/1.4 system-ui,sans-serif;
  cursor:pointer;
}
#cic-controls #cic-changes:hover { background:#8290a330; }
#cic-controls #cic-changes:disabled { cursor:progress; opacity:.75; }
#cic-changes:focus-visible, #cic-recipe-log:focus-visible { outline:2px solid #60a5fa; outline-offset:2px; }
`);

  // Recipe discovery stays bounded to game UI props; no requests or cookie reads.
  const extractPageRecipes = (() => {
    try {
    const page = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
    const pageDoc = page.document;
    const pageObjectPrototype = page.Object?.prototype;
    const plain = x => {
      if (x === null || typeof x !== 'object') return false;
      const proto = Object.getPrototypeOf(x);
      return proto === Object.prototype || proto === pageObjectPrototype || proto === null;
    };
    const isMap = x => x instanceof Map || (typeof page.Map === 'function' && x instanceof page.Map);
    const recipeField = /^(?:known|discovered|best|optimal|local|board|all|stored|saved|successful|player|user)?(?:recipes?|recipe(?:map|list|history|data|tree)|combinations?|combination(?:map|list|history|data)|mergehistory|crafthistory|crafts)$/i;
    const skip = /(?:password|token|credential|authorization|secret|cookie|account|session|email|profile|firebase|auth)/i;
    const ingredientPairs = [
      ['ingredient1','ingredient2'],['ingredient1Id','ingredient2Id'],['ingredientA','ingredientB'],['ingredientAId','ingredientBId'],
      ['input1','input2'],['input1Id','input2Id'],['inputA','inputB'],['inputAId','inputBId'],['left','right'],['leftId','rightId'],
      ['first','second'],['firstId','secondId'],['firstConcept','secondConcept'],['firstConceptId','secondConceptId'],
      ['concept1','concept2'],['concept1Id','concept2Id'],['a','b'],['aId','bId'],['parent1','parent2'],['parent1Id','parent2Id']
    ];
    const resultFields = ['result','resultId','resultConcept','resultConceptId','output','outputId','outputConcept','outputConceptId','product','productId','createdConcept','createdConceptId'];
    const inputArrays = ['ingredients','ingredientIds','inputs','inputIds','parents','parentIds','from','components'];
    const nativeKeys = obj => Object.keys(obj).filter(k => !skip.test(k) && !/^_?react|^__/.test(k));
    function own(obj,k) {
      const d = Object.getOwnPropertyDescriptor(obj,k);
      return d && 'value' in d ? d.value : undefined;
    }
    function extract(items) {
      const ids = new Map(), names = new Map();
      for (const x of items) {
        if (typeof x.id !== 'string' || !x.name) continue;
        ids.set(x.id,x);
        const name = x.name.trim().toLowerCase();
        names.set(name,names.has(name)?null:x.id);
      }
      const resolve = val => {
        if (typeof val === 'number' || typeof val === 'string') {
          const s = String(val).trim();
          return ids.has(s) ? s : names.get(s.toLowerCase()) || null;
        }
        if (!plain(val)) return null;
        for (const key of ['id','conceptId','concept_id','name','text','label']) {
          const v = own(val,key);
          if (typeof v !== 'number' && typeof v !== 'string') continue;
          const hit = resolve(v); if (hit) return hit;
        }
        return null;
      };
      const output = new Map();
      function add(a,b,c) {
        a=resolve(a);b=resolve(b);c=resolve(c);
        if (!a || !b || !c || a===c || b===c) return;
        const pair=[a,b].sort();
        const key=JSON.stringify([pair,c]);
        output.set(key,{ingredients:pair,result:c,source:'page-state'});
      }
      function explicit(obj,context) {
        if (!plain(obj)) return;
        let result=null;
        for (const key of resultFields) { result=resolve(own(obj,key));if(result)break; }
        result=result||context;
        if (!result) return;
        for (const [ka,kb] of ingredientPairs) add(own(obj,ka),own(obj,kb),result);
        for (const key of inputArrays) {
          const p=own(obj,key);if(Array.isArray(p)&&p.length===2)add(p[0],p[1],result);
        }
      }
      const seenRecipe=new WeakSet();
      let recipeBudget=15000;
      const deadline=Date.now()+28;
      function recipeWalk(value,context=null,depth=0) {
        if (!value || typeof value!=='object' || depth>7 || Date.now()>deadline || recipeBudget--<=0 || seenRecipe.has(value))return;
        seenRecipe.add(value);
        if(Array.isArray(value)) {
          // A pair under an explicit result-keyed recipe collection.
          if(context && value.length===2 && resolve(value[0]) && resolve(value[1]))add(value[0],value[1],context);
          for(const v of value.slice(0,12000))recipeWalk(v,context,depth+1);
          return;
        }
        if(isMap(value)) {
          for(const [k,v] of value){
            if(recipeBudget<=0||Date.now()>deadline)break;
            if(typeof k==='string'){
              const p=k.split(/\s*[,|:+]\s*/);
              if(p.length===2&&resolve(p[0])&&resolve(p[1]))add(p[0],p[1],v);
            }
            recipeWalk(v,resolve(k)||context,depth+1);
          }
          return;
        }
        if(!plain(value))return;
        const ownResult=resultFields.map(k=>resolve(own(value,k))).find(Boolean)||context;
        explicit(value,ownResult);
        for(const k of nativeKeys(value)) {
          if(recipeBudget<=0||Date.now()>deadline)break;
          const v=own(value,k);
          const pair=k.split(/\s*[,|:+]\s*/);
          if(pair.length===2&&resolve(pair[0])&&resolve(pair[1]))add(pair[0],pair[1],v);
          // For board maps keyed by result ID or name, carry down that result.
          recipeWalk(v,resolve(k)||ownResult,depth+1);
        }
      }
      // Gather from React/Solid-style UI own props only; never access credentials,
      // the site's network requests or whole-window/global storage.
      const starts=[];
      for(const el of [pageDoc.querySelector('#sidebar'),pageDoc.querySelector('#board'),
        ...Array.from(pageDoc.querySelectorAll('#sidebar [data-concept-id]')).slice(0,12)]) {
        if(!el)continue;
        for(const key of Object.keys(el)) {
          if(key.startsWith('__reactProps$'))starts.push(own(el,key));
          if(key.startsWith('__reactFiber$')) {
            let f=own(el,key), n=0;
            while(f && n++<28) {
              starts.push(own(f,'memoizedProps'),own(f,'memoizedState'));
              f=own(f,'return');
            }
          }
        }
      }
      let budget=20000;
      const seen=new WeakSet();
      function walk(obj,depth=0){
        if(!obj||typeof obj!=='object'||depth>10||Date.now()>deadline||budget--<=0||seen.has(obj))return;
        seen.add(obj);
        if(isMap(obj)){
          for(const v of obj.values()){if(budget<=0||Date.now()>deadline)break;walk(v,depth+1);}
          return;
        }
        if(Array.isArray(obj)){for(const v of obj.slice(0,12000)){if(budget<=0||Date.now()>deadline)break;walk(v,depth+1);}return;}
        if(!plain(obj))return;
        explicit(obj,null);
        const context=resolve(own(obj,'conceptId'))||resolve(own(obj,'id'));
        for(const k of nativeKeys(obj)) {
          if(budget<=0||Date.now()>deadline)break;
          // Don't traverse renderer links or event callbacks.
          if(['return','child','sibling','alternate','stateNode','_owner','dependencies','ref','queue'].includes(k))continue;
          const value=own(obj,k);
          if(recipeField.test(k.replace(/[_-]/g,'')))recipeWalk(value,context,0);
          else walk(value,depth+1);
        }
      }
      for(const start of starts)walk(start);
      return Array.from(output.values());
    }
    return extract;
    } catch { return () => []; }
  })();
  const BUTTON_ID = 'cic-copy-inventory';
  let running = null, toastTimer = null, buttonTimer = null;
  const $ = (selector, root = document) => root.querySelector(selector);
  // Reuse one collator instead of constructing one per sort comparison.
  const compareNames = new Intl.Collator('en',{sensitivity:'base'}).compare;
  const clean = text => String(text || '').replace(/\s+/g, ' ').trim();
  const frame = () => new Promise(resolve => {
    let settled = false;
    const finish = () => { if (!settled) { settled = true; clearTimeout(timer); resolve(); } };
    const timer = setTimeout(finish, 45);
    requestAnimationFrame(finish);
  });
  async function settle() {
    await frame();
    await frame();
  }
  function sidebar() { return $('#sidebar'); }
  function total(side) {
    const text = clean(side?.firstElementChild?.textContent);
    const match = text.match(/([\d,]+)\s*concepts?/i);
    return match ? Number(match[1].replace(/,/g, '')) : null;
  }
  function list(side) {
    if (!side) return null;
    const primary = side.querySelector('.overflow-y-scroll.overflow-x-hidden');
    if (primary) return primary;
    let node = side.querySelector('[data-concept-id]');
    while (node && node !== side) {
      if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
      node = node.parentElement;
    }
    return null;
  }
  function capture(container, entries, withComplexity = false) {
    for (const chip of container.querySelectorAll('[data-concept-id]')) {
      const id = chip.getAttribute('data-concept-id');
      const name = clean(chip.querySelector('span')?.textContent || chip.textContent);
      if (id && name && /^\d+$/.test(id)) {
        const badge = withComplexity ? chip.querySelector(':scope > .font-mono') : null;
        const number = clean(badge?.textContent);
        const complexity = withComplexity && /^\d+$/.test(number) && Number(number)>=1 && Number.isSafeInteger(Number(number)) ? Number(number) : null;
        const previous = entries.get(id);
        entries.set(id, {id, name, complexity: complexity ?? previous?.complexity ?? null});
      }
    }
  }
  function setSearch(input, value) {
    if (!input) return;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    if (setter) setter.call(input, value); else input.value = value;
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.dispatchEvent(new Event('change', {bubbles: true}));
  }
  function show(message, level = 'complete') {
    let toast = $('#' + 'cic-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'cic-toast';
      toast.setAttribute('role', 'status');
      document.body.append(toast);
    }
    toast.dataset.level = level;
    toast.textContent = message;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.remove(), 6500);
  }
  function label(text, disabled = false) {
    const button = $('#' + BUTTON_ID);
    if (button) {
      button.textContent = text;
      button.dataset.short=disabled?'Reading…':text==='Copy inventory'?'Copy':text.startsWith('Copied')?'Copied':text;
      button.setAttribute('aria-label',text);
      button.disabled = disabled;
      const changes=$('#cic-changes');
      if(changes)changes.disabled=disabled;
    }
  }
  function mount() {
    const side = sidebar();
    const header = side?.firstElementChild;
    if (!header || !/Knowledge/i.test(header.textContent) || $('#' + BUTTON_ID, side)) return;
    const btn = document.createElement('button');
    btn.id = BUTTON_ID;
    btn.type = 'button';
    btn.textContent = running ? 'Copying…' : 'Copy inventory';
    btn.disabled = Boolean(running);
    btn.dataset.short=running?'Reading…':'Copy';
    btn.setAttribute('aria-label',btn.textContent);
    btn.title = 'Copy all items, complexity and recipes (Ctrl+Shift+Y). Full logs are in the userscript menu.';
    btn.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      void start();
    });
    const controls = document.createElement('div');
    controls.id = 'cic-controls';
    const recipeBtn = document.createElement('button');
    recipeBtn.id = 'cic-recipe-log';
    recipeBtn.type = 'button';
    recipeBtn.textContent = 'Recipe log';
    recipeBtn.dataset.liveCount = '';
    recipeBtn.dataset.short='Log';
    recipeBtn.title = 'View automatically tracked combinations or add confirmed recipes';
    recipeBtn.addEventListener('click',event=>{ event.preventDefault(); event.stopPropagation(); if (!running) void editRecipes(); });
    const changes=document.createElement('button');
    changes.id='cic-changes';
    changes.type='button';
    changes.disabled=Boolean(running);
    changes.textContent='Changes';
    changes.title='Copy only changes since the last full inventory or patch in this tab. Paste in the same chat.';
    changes.addEventListener('click',event=>{
      event.preventDefault();event.stopPropagation();void start('changes');
    });
    controls.append(btn,changes,recipeBtn);
    header.append(controls);
    void refreshLiveCount();
  }
  // A lightweight periodic check handles single-page navigation without watching
  // hundreds of virtual-list mutations per scroll.
  // Mount only after the live tracker has initialized.

  // Resolve as soon as React commits the requested change. The timer is an
  // upper bound for missing updates, not a sleep between virtual pages.
  function waitDOM(root, test, timeout, options = {childList:true,subtree:true,characterData:true,attributes:true}) {
    const current=test();
    if(current)return Promise.resolve(current);
    return new Promise((resolve,reject)=>{
      const finish=(value,error)=>{
        observer.disconnect(); clearTimeout(timer);
        if(error)reject(error);else resolve(value);
      };
      const observer=new MutationObserver(()=>{
        try{const value=test();if(value)finish(value);}catch(error){finish(null,error);}
      });
      const timer=setTimeout(()=>finish(null),timeout);
      observer.observe(root,options);
    });
  }
  const rowChanges={subtree:true,childList:true,attributes:true,attributeFilter:['data-concept-id']};
  const rowSelector='[data-concept-id]';
  function windowKey(el){
    const chips=el.querySelectorAll(rowSelector);
    return chips.length+':'+chips[0]?.dataset.conceptId+':'+chips[chips.length-1]?.dataset.conceptId;
  }
  function assertBoard(side,key){
    if(!onBoard()||!side.isConnected||sidebar()!==side||boardKey()!==key)
      throw new Error('Board changed. Copy again on the current board.');
  }
  async function moveList(el,top){
    if(Math.abs(el.scrollTop-top)<1)return;
    const prev=windowKey(el);
    el.scrollTop=top;
    // Notify the list immediately. Browsers otherwise coalesce scroll events
    // until the next paint. Native scroll remains available to deferred lists.
    el.dispatchEvent(new Event('scroll'));
    const updated=await waitDOM(el,()=>windowKey(el)!==prev&&el.querySelector(rowSelector),95,rowChanges);
    if(!updated)await settle();
  }

  // Some Knowledge lists virtualize by clientHeight. Give the list a larger
  // viewport for this read only, keeping the visible footprint unchanged.
  // Fixed-height virtualizers get normal sized steps if they ignore the resize.
  const fixedLists=new WeakSet();
  async function quickSweep(side,withComplexity,key){
    const el=list(side),expected=total(side),entries=new Map();
    if(!el?.clientHeight)throw new Error('Open the Knowledge sidebar first.');
    capture(el,entries,withComplexity);
    if(entries.size===expected)return {entries,method:'visible'};
    entries.clear();
    const height=el.clientHeight;
    let stride=height,expanded=false;
    try{
      await moveList(el,0);
      assertBoard(side,key);
      const original=el.querySelectorAll(rowSelector).length;
      const taller=Math.min(24000,Math.ceil(el.scrollHeight+height),height*40);
      if(original&&original<180&&taller>height*3&&!fixedLists.has(el)){
        el.style.setProperty('--cic-height',taller+'px');
        el.style.setProperty('--cic-extra',(taller-height)+'px');
        el.setAttribute('data-cic-viewport','');
        expanded=true;
        el.dispatchEvent(new Event('scroll'));
        const resized=await waitDOM(el,()=>el.querySelectorAll(rowSelector).length>original*1.5,70,rowChanges);
        if(resized){
          stride=el.clientHeight;
        }else{
          fixedLists.add(el);
          resetViewport(el);expanded=false;
        }
      }
      let pages=0;
      // Read the larger window only after its own row count has changed.
      while(++pages<=3000){
        assertBoard(side,key);
        if(!el.isConnected||total(side)!==expected)break;
        capture(el,entries,withComplexity);
        if(entries.size===expected)break;
        const max=el.scrollHeight-el.clientHeight,here=el.scrollTop;
        if(here>=max-1)break;
        await moveList(el,Math.min(max,here+Math.max(1,Math.floor(stride*.96))));
        if(el.scrollTop<=here)break;
      }
      return {entries,method:expanded?'batch':'scan'};
    }finally{
      if(expanded)resetViewport(el);
    }
  }
  function resetViewport(el){
    el.removeAttribute('data-cic-viewport');
    el.style.removeProperty('--cic-height');
    el.style.removeProperty('--cic-extra');
  }

  async function retrySweep(side, withComplexity, key) {
    const entries = new Map();
    const el = list(side);
    if (!el) throw new Error('Open the Knowledge list first.');
    if (!el.clientHeight) throw new Error('Open the Knowledge sidebar first.');
    const expected = total(side);
    capture(el, entries, withComplexity);
    if(entries.size===expected)return entries;
    if(el.scrollTop>0){el.scrollTop=0;await settle();capture(el,entries,withComplexity);}
    let steps = 0;
    while (steps++ < 3000) {
      assertBoard(side,key);
      if (!el.isConnected) throw new Error('Knowledge list changed. Try copying again.');
      const max = Math.max(0, el.scrollHeight - el.clientHeight);
      const here = el.scrollTop;
      if (expected !== null && entries.size === expected) break;
      if (here >= max - 1) break;
      const next = Math.min(max, here + Math.max(24, Math.floor(el.clientHeight * .78)));
      el.scrollTop = next;
      const oldSize=entries.size;
      await frame();
      capture(el, entries, withComplexity);
      // React may commit virtualization one frame after the scroll event.
      if(entries.size===oldSize){await frame();capture(el,entries,withComplexity);}
      label(expected === null ? 'Copying ' + entries.size + '…' : 'Copying ' + entries.size + '/' + expected + '…', true);
      if (el.scrollTop <= here) break;
    }
    if(entries.size!==expected){await frame();capture(el, entries, withComplexity);}
    return entries;
  }
  // Optional fast path for the virtual list's own data. Never trust an
  // uncalibrated React prop: compare every ID/name/best complexity with a
  // complete UI scan first, then read the *current* data on each click.
  // Any shape/count/name disagreement falls back to the real sidebar.
  let calibrated=null;
  const ownValue=(obj,key)=>{
    if(!obj||typeof obj!=='object')return undefined;
    const d=Object.getOwnPropertyDescriptor(obj,key);
    return d&&'value' in d?d.value:undefined;
  };
  const firstValue=(obj,keys)=>{for(const key of keys){const v=ownValue(obj,key);if(v!==undefined&&v!==null)return v;}};
  const plausibleId=v=>(typeof v==='string'||typeof v==='number')&&/^\d+$/.test(String(v));
  function directRow(row,key){
    if(!row||typeof row!=='object')return null;
    if(Array.isArray(row)){
      if(row.length===3&&plausibleId(row[0]))return directRow({id:row[0],name:row[1],complexity:row[2]});
      if(row.length===2&&plausibleId(key))return directRow({id:key,name:row[0],complexity:row[1]});
      return null;
    }
    let inner=firstValue(row,['concept','item','data','entry','knowledge','info','value','conceptData'])||row;
    if(!inner||typeof inner!=='object')inner=row;
    const id=firstValue(row,['conceptId','concept_id'])??firstValue(inner,['conceptId','concept_id','id'])??ownValue(row,'id')??key;
    const name=firstValue(row,['name','label','text','conceptName'])??firstValue(inner,['name','label','text','conceptName']);
    const fields=['bestComplexity','best_complexity','boardComplexity','board_complexity','myComplexity','localComplexity','userComplexity','personalComplexity','complexity'];
    const complexity=firstValue(row,fields)??firstValue(inner,fields);
    if(!plausibleId(id)||typeof name!=='string'||!clean(name)||
      !/^\d+$/.test(String(complexity))||!Number.isSafeInteger(Number(complexity))||Number(complexity)<1)return null;
    return {id:String(id),name:clean(name),complexity:Number(complexity)};
  }
  function candidateRows(obj,count){
    // The virtualizer can receive a flat list, a map by ID, or arrays of
    // groups/rows. A candidate needs a unique item for every Knowledge entry.
    if(!obj||typeof obj!=='object')return null;
    const entries=new Map();
    let budget=4*count+64;
    function collect(value,key,depth){
      if(!value||typeof value!=='object'||depth>5||--budget<0)return false;
      const item=directRow(value,key);
      if(item){
        if(entries.has(item.id)||entries.size>=count)return false;
        entries.set(item.id,item);return true;
      }
      if(Array.isArray(value)){
        if(value.length===2&&plausibleId(value[0]))return collect(value[1],value[0],depth+1);
        if(value.length>count+32)return false;
        for(const child of value)if(!collect(child,undefined,depth+1))return false;
        return true;
      }
      if(Object.prototype.toString.call(value)==='[object Map]'){
        if(value.size>count)return false;
        for(const [k,v] of value)if(!collect(v,k,depth+1))return false;
        return true;
      }
      if(depth){
        const group=firstValue(value,['items','concepts','entries','rows','data','knowledge','props']);
        if(group&&group!==value)return collect(group,undefined,depth+1);
      }
      const keys=Object.keys(value);
      if(!keys.length||keys.length>count||!keys.every(plausibleId))return false;
      for(const k of keys)if(!collect(ownValue(value,k),k,depth+1))return false;
      return true;
    }
    return collect(obj,undefined,0)&&entries.size===count?entries:null;
  }
  function matchingEntries(candidate,observed,complexity){
    for(const [id,item] of observed){
      const found=candidate.get(id);
      if(!found||found.name!==item.name||(complexity&&found.complexity!==item.complexity))return false;
    }
    return true;
  }
  function uiCandidates(expected,observed,wanted=null){
    if(!Number.isInteger(expected)||expected<1||!observed.size)return [];
    try{
      const doc=(typeof unsafeWindow!=='undefined'?unsafeWindow:window).document;
      const pageSide=doc.querySelector('#sidebar');
      if(!pageSide)return [];
      const pageList=pageSide.querySelector('.overflow-y-scroll.overflow-x-hidden');
      const pageChip=pageSide.querySelector('[data-concept-id]');
      const roots=[['sidebar',pageSide],['list',pageList],['chip',pageChip]];
      const matches=[],seen=new WeakMap(),deadline=Date.now()+35;
      let budget=950;
      // Limit the walk to Knowledge/UI data-bearing props, not application
      // globals, arbitrary hooks, network state, credential or account data.
      const dataKey=/^(?:items?|concepts?|knowledge|inventory|entries|rows?|data|values?|list|groups?|sections?|grouped(?:Items|Concepts|Knowledge|Rows|Entries|Data)|filtered(?:Items|Concepts|Knowledge|Data|Rows)|sorted(?:Items|Concepts|Knowledge|Data|Rows)|all(?:Items|Concepts|Knowledge)|known(?:Items|Concepts)|board(?:Data|Concepts|Knowledge)?|[a-z]*concept(?:s|List|Map|Entries|Data|Items|Rows|sById)|[a-z]*knowledge(?:Map|List|Data|Items|Entries)?|itemData|rowData|virtualItems|visibleItems|props|state|memoizedState)$/i;
      function walk(obj,path,depth){
        if(!obj||typeof obj!=='object'||depth>6||budget--<=0||Date.now()>deadline)return;
        if(wanted&&!wanted.startsWith(path)&&!path.startsWith(wanted))return;
        if(wanted&&path===wanted){
          const rows=candidateRows(obj,expected);
          if(rows&&matchingEntries(rows,observed,false))matches.push({path,rows});
          return;
        }
        if(!wanted){
          if(seen.has(obj))return;
          seen.set(obj,path);
          const rows=candidateRows(obj,expected);
          if(rows&&matchingEntries(rows,observed,false))matches.push({path,rows});
        }
        if(Array.isArray(obj)){
          // React useMemo stores [value, dependencies]. Inspect the value only.
          if(obj.length===2&&/\/(?:memoizedState|state)$/.test(path))walk(obj[0],path+'/value',depth+1);
          return;
        }
        if(Object.prototype.toString.call(obj)==='[object Map]')return;
        for(const k of Object.keys(obj)){
          if(!dataKey.test(k))continue;
          walk(ownValue(obj,k),path+'/'+k,depth+1);
        }
      }
      for(const [name,el] of roots){
        if(!el)continue;
        for(const k of Object.keys(el)){
          if(k.startsWith('__reactProps$'))walk(ownValue(el,k),name+'/props',0);
          if(k.startsWith('__reactFiber$')){
            let f=ownValue(el,k);
            let top=f,hops=0;
            while(ownValue(top,'return')&&hops++<100)top=ownValue(top,'return');
            const committed=ownValue(ownValue(top,'stateNode'),'current');
            if(committed&&committed!==top){
              const alternate=ownValue(f,'alternate');
              if(!alternate)continue;
              let altTop=alternate,altHops=0;
              while(ownValue(altTop,'return')&&altHops++<100)altTop=ownValue(altTop,'return');
              if(altTop!==committed)continue;
              f=alternate;
            }
            for(let i=0;f&&i<20;i++,f=ownValue(f,'return')){
              walk(ownValue(f,'memoizedProps'),name+'/fiber'+i+'/props',0);
              // Hook position is independent of the nested data depth.
              const prefix=name+'/fiber'+i+'/state';
              if(wanted&&!wanted.startsWith(prefix))continue;
              let hook=ownValue(f,'memoizedState');
              for(let n=0;hook&&n<40;n++,hook=ownValue(hook,'next')){
                const value=ownValue(hook,'memoizedState');
                if(value===undefined&&n===0)walk(hook,prefix,0);
                else walk(value,prefix+n+'/memoizedState',0);
              }
            }
          }
        }
      }
      return matches;
    }catch{return [];}
  }
  function tryDirect(side){
    if(!calibrated||calibrated.key!==boardKey()||calibrated.side!==side)return null;
    const count=total(side),observed=new Map(),container=list(side);
    if(!container)return null;
    capture(container,observed,false);
    if(!observed.size)return null;
    const hits=uiCandidates(count,observed,calibrated.path);
    if(hits.length!==1||total(side)!==count)return null;
    return hits[0].rows;
  }
  function calibrateDirect(side,entries){
    calibrated=null;
    if(!entries.size||Array.from(entries.values()).some(x=>x.complexity===null))return;
    const visibleRows=new Map(),container=list(side);
    if(!container)return;
    capture(container,visibleRows,true);
    const hits=uiCandidates(entries.size,visibleRows);
    const match=hits.find(h=>matchingEntries(h.rows,entries,true));
    if(match)calibrated={key:boardKey(),side,path:match.path};
  }

  // Toggle the real game's Complexity display temporarily, rather than
  // estimating complexity from names or confusing it with Distance to best.
  const visible = el => !!el?.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  function styleOptions() {
    return [...document.querySelectorAll('button[aria-pressed]')].filter(visible).filter(el =>
      /No extra information|Shows your best complexity|Shows how far you are from the global lowest complexity/i.test(el.textContent));
  }
  function closeControl() {
    return [...document.querySelectorAll('button')].find(el => visible(el) &&
      /^(?:Close(?: \(Esc\))?)$/i.test(clean(el.getAttribute('aria-label') || el.title || el.textContent)));
  }
  async function until(fn,timeout=2200) {
    return waitDOM(document.body,fn,timeout,{
      subtree:true,childList:true,attributes:true,attributeFilter:['aria-pressed','class','hidden','style']
    });
  }
  async function openSettings(side) {
    const opts=styleOptions();
    if(opts.length && closeControl())return opts;
    const button=side.querySelector('button[aria-label="Knowledge settings"]');
    if(!button)return null;
    button.click();
    return await until(()=>{const o=styleOptions();return o.length>=3&&closeControl()?o:null;});
  }
  async function closeSettings() {
    if(!styleOptions().length)return;
    const close=closeControl();
    if(close){
      close.click();
      await waitDOM(document.body,()=>!close.isConnected||!visible(close),175);
    }
  }
  function styleKey(el) {
    const text=el?.textContent||'';
    if(/Shows your best complexity/i.test(text))return 'complexity';
    if(/No extra information/i.test(text))return 'clean';
    if(/Shows how far you are from the global lowest complexity/i.test(text))return 'distance';
    return null;
  }
  async function enableComplexity(side, state) {
    state.preexisting=styleOptions().length>0;
    try {
      const opts=await openSettings(side);
      if(!opts)return;
      const old=opts.find(el=>el.getAttribute('aria-pressed')==='true');
      const target=opts.find(el=>styleKey(el)==='complexity');
      state.original=styleKey(old);
      if(!state.original||!target)return;
      if(state.original!=='complexity'){
        target.click();
        state.changed=true;
        state.enabled=!!(await until(()=>styleOptions().find(el=>styleKey(el)==='complexity'&&el.getAttribute('aria-pressed')==='true')));
      }else state.enabled=true;
    }finally {
      // The scanner needs an unobstructed Knowledge sidebar.
      await closeSettings();
    }
  }
  async function restoreStyle(side,state) {
    if(!state.changed&&!state.preexisting)return;
    try {
      const opts=await openSettings(side);
      if(state.changed){
        const old=opts?.find(el=>styleKey(el)===state.original);
        if(!old)throw new Error('Original display setting unavailable');
        if(old.getAttribute('aria-pressed')!=='true')old.click();
        if(!(await until(()=>styleOptions().find(el=>styleKey(el)===state.original&&el.getAttribute('aria-pressed')==='true'))))throw new Error('Display did not restore');
      }
    }finally {
      if(!state.preexisting)await closeSettings();
    }
  }
  function boardKey(){
    const id=location.pathname.match(/^\/board\/([^/]+)/)?.[1];
    return 'cic-recipes-v2:'+(id || 'unknown-board');
  }
  // Passive live tracker: correlate our own drag with the game's two loading
  // instances, then observe their replacement. No network hooks or requests.
  const liveKey=()=>boardKey().replace('cic-recipes-v2:','cic-live-recipes-v1:');
  const onBoard=()=>/^\/board\/[^/]+/.test(location.pathname);
  let liveWrites=Promise.resolve(), liveStorageError=false;
  async function readLive(key=liveKey()){
    try{
      const rows=await GM.getValue(key,[]);
      return Array.isArray(rows)?rows.filter(r=>r&&Array.isArray(r.ingredients)&&r.ingredients.length===2&&r.ingredients.every(x=>x&&typeof x.id==='string'&&typeof x.name==='string')&&(r.status==='observed'||r.status==='unresolved')&&Number.isInteger(r.count)&&r.count>0):[];
    }catch{liveStorageError=true;return [];}
  }
  function liveSignature(row){
    return JSON.stringify([row.ingredients.map(x=>x.id),row.result?.id??null,row.status,row.reason??null]);
  }
  function aggregateLive(rows,event){
    const key=liveSignature(event), existing=rows.find(r=>liveSignature(r)===key);
    if(existing){existing.count++;existing.last_seen=event.last_seen;}
    else rows.push(event);
    return rows;
  }
  function recordLive(key,ingredients,result,reason){
    const now=new Date().toISOString();
    const event={ingredients,result:result||null,status:result?'observed':'unresolved',
      ...(reason?{reason}:{}),count:1,first_seen:now,last_seen:now};
    const save=async()=>{
      // Don't overwrite storage if an actual read fails. Serialize overlapping
      // writes in this tab and, where supported, across tabs on the same board.
      const write=async()=>{
        const rows=await GM.getValue(key,[]);
        if(!Array.isArray(rows))throw new Error('Unexpected recipe storage format');
        await GM.setValue(key,aggregateLive(rows,event));
      };
      if(typeof navigator.locks?.request==='function'){
        let entered=false;
        try{await navigator.locks.request(key,async()=>{entered=true;await write();});}
        catch(e){if(entered)throw e;await write();}
      }else await write();
    };
    liveWrites=liveWrites.then(save).then(()=>{
      if(key===liveKey())void refreshLiveCount();
    }).catch(()=>{
      liveStorageError=true;
      show('Live recipe could not be saved. Check userscript storage.','error');
    });
  }
  async function refreshLiveCount(){
    const btn=$('#cic-recipe-log');
    if(!btn)return;
    const key=liveKey(), rows=await readLive(key);
    if(key!==liveKey()||!btn.isConnected)return;
    updateLiveCount(btn,rows);
  }
  function updateLiveCount(btn,rows){
    if(!btn)return;
    const count=rows.filter(r=>r.status==='observed').reduce((n,r)=>n+r.count,0);
    const unresolved=rows.filter(r=>r.status==='unresolved').reduce((n,r)=>n+r.count,0);
    const suffix=count?' ('+count+')':'';
    if(btn.dataset.liveCount!==String(count)){
      btn.dataset.liveCount=String(count);
      btn.textContent='Recipe log'+suffix;
      btn.dataset.short='Log'+suffix;
      btn.setAttribute('aria-label',btn.textContent);
    }
    btn.title=count+' observed merges; '+unresolved+' unresolved. Click to see history or add recipes.';
  }
  function chipInfo(el){
    const chip=el.matches?.('[data-chip="true"]')?el:el.querySelector('[data-chip="true"]');
    if(!chip)return null;
    const id=chip.getAttribute('data-concept-id'),name=clean(chip.querySelector('span')?.textContent||chip.textContent);
    return id&&name&&/^\d+$/.test(id)?{id,name}:null;
  }
  function boardInstances(root){
    const map=new Map();
    if(!root)return map;
    for(const el of root.querySelectorAll('[data-instance="true"][data-instance-id]')){
      const item=chipInfo(el);
      if(!item)continue;
      const rect=el.getBoundingClientRect();
      map.set(el.dataset.instanceId,{instance:el.dataset.instanceId,item,loading:el.dataset.loading==='true',rect});
    }
    return map;
  }
  const near=(r,p,pad=0)=>r&&p&&p.x>=r.left-pad&&p.x<=r.right+pad&&p.y>=r.top-pad&&p.y<=r.bottom+pad;
  const overlaps=(a,b)=>a&&b&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
  const center=r=>({x:(r.left+r.right)/2,y:(r.top+r.bottom)/2});
  let liveDrag=null, liveRoot=null, liveObserver=null, liveTimer=null;
  const livePending=[];
  function stopLiveObserver(){
    liveObserver?.disconnect();liveObserver=null;liveRoot=null;
    clearTimeout(liveTimer);liveTimer=null;
  }
  function finishLive(p,result,reason){
    const idx=livePending.indexOf(p);
    if(idx<0)return;
    livePending.splice(idx,1);
    if(p.pair)recordLive(p.key,p.pair.map(x=>x.item),result?.item??null,reason);
  }
  // Match the exact loading flags before treating a drag as an attempted merge.
  // A normal move, canceled drag, or ambiguous overlap never becomes a recipe.
  function matchLoading(p,now){
    const pairs=[];
    for(const source of now.values()){
      if(!source.loading||source.item.id!==p.source.id)continue;
      if(p.sourceInstance?source.instance!==p.sourceInstance:p.initial.has(source.instance))continue;
      if(p.initial.get(source.instance)?.loading)continue;
      for(const target of now.values()){
        if(!target.loading||target.instance===source.instance||!p.targets.has(target.instance)||p.initial.get(target.instance)?.loading)continue;
        if(!near(target.rect,center(source.rect),45)&&!overlaps(target.rect,source.rect))continue;
        pairs.push([source,target]);
      }
    }
    return pairs.length===1?pairs[0]:null;
  }
  function getResultCandidates(p,now){
    const [a,b]=p.pair;
    if(now.has(a.instance)||now.has(b.instance))return [];
    return [...now.values()].filter(r=>!p.loadingSnapshot.has(r.instance)&&!r.loading&&
      near(r.rect,p.anchor,60));
  }
  function scanLive(){
    if(!liveRoot)return;
    if(!liveRoot.isConnected||!onBoard()){
      for(const p of [...livePending])finishLive(p,null,'board_closed');
      liveDrag=null;stopLiveObserver();return;
    }
    const now=boardInstances(liveRoot),time=Date.now();
    for(const p of [...livePending]){
      if(p.key!==liveKey()){finishLive(p,null,'board_changed');continue;}
      if(!p.pair){
        const pair=matchLoading(p,now);
        // The same loading instance must never be assigned to two drags.
        if(pair&&!livePending.some(q=>q!==p&&q.pair?.some(a=>pair.some(b=>a.instance===b.instance)))){
          p.pair=pair;p.anchor=center(pair[1].rect);
          p.loadingSnapshot=new Set(now.keys());p.loadingAt=time;
        }else if(time-p.started>5000)finishLive(p,null,'no_loading');
      }
    }
    const completed=new Map();
    for(const p of livePending){
      if(!p.pair)continue;
      const [a,b]=p.pair;
      const currentA=now.get(a.instance),currentB=now.get(b.instance);
      if(!currentA&&!currentB){
        p.removedAt??=time;
        completed.set(p,getResultCandidates(p,now));
      }else if(currentA&&!currentA.loading&&currentB&&!currentB.loading){
        p.returnedAt??=time;
      }else p.returnedAt=null;
    }
    for(const [p,candidates] of completed){
      if(candidates.length===1&&!Array.from(completed).some(([q,rs])=>q!==p&&rs.some(r=>r.instance===candidates[0].instance))){
        finishLive(p,candidates[0]);
      }else if(candidates.length>1){
        finishLive(p,null,'multiple_possible_results');
      }else if(time-p.removedAt>900)finishLive(p,null,candidates.length?'shared_result_candidate':'result_not_observed');
    }
    for(const p of [...livePending]){
      if(!p.pair)continue;
      if(p.returnedAt&&time-p.returnedAt>900)finishLive(p,null,'ingredients_returned_without_observed_result');
      else if(time-p.loadingAt>45000)finishLive(p,null,'result_timeout');
    }
    clearTimeout(liveTimer);liveTimer=null;
    if(livePending.length)liveTimer=setTimeout(scanLive,220);
    else if(!liveDrag)stopLiveObserver();
  }
  function observeLive(root){
    if(root===liveRoot)return;
    for(const p of [...livePending])finishLive(p,null,'board_changed');
    stopLiveObserver();liveRoot=root;
    liveObserver=new MutationObserver(scanLive);
    liveObserver.observe(root,{subtree:true,childList:true,attributes:true,attributeFilter:['data-loading','data-concept-id','data-instance-id']});
  }
  function startLiveDrag(e){
    if(!onBoard()||e.button!==0||e.isPrimary===false||running)return;
    const chip=e.target?.closest?.('[data-chip="true"][data-concept-id]');
    const root=$('#instances');
    if(!chip||!root||(!root.contains(chip)&&!sidebar()?.contains(chip)))return;
    const source=chipInfo(chip);
    if(!source)return;
    const initial=boardInstances(root),instance=chip.closest('[data-instance-id]');
    if(instance?.dataset.loading==='true')return;
    observeLive(root);
    liveDrag={key:liveKey(),pointer:e.pointerId,source,sourceInstance:instance?.dataset.instanceId??null,
      initial,start:{x:e.clientX,y:e.clientY}};
  }
  function endLiveDrag(e){
    const p=liveDrag;
    if(!p||e.pointerId!==p.pointer)return;
    liveDrag=null;
    if(e.type==='pointercancel'||p.key!==liveKey()||Math.hypot(e.clientX-p.start.x,e.clientY-p.start.y)<5){
      if(!livePending.length)stopLiveObserver();return;
    }
    const before=boardInstances(liveRoot),point={x:e.clientX,y:e.clientY};
    const sourceRect=before.get(p.sourceInstance)?.rect;
    const targets=new Set([...before.values()].filter(r=>p.initial.has(r.instance)&&r.instance!==p.sourceInstance&&!p.initial.get(r.instance)?.loading&&
      (near(r.rect,point,38)||overlaps(sourceRect,r.rect))).map(r=>r.instance));
    if(!targets.size){if(!livePending.length)stopLiveObserver();return;}
    livePending.push({...p,before,targets,started:Date.now()});
    // Pointerup capture occurs before the game's normal drop handler.
    // The observer sees subsequent loading and result changes.
    setTimeout(scanLive,0);
  }
  document.addEventListener('pointerdown',startLiveDrag,true);
  document.addEventListener('pointerup',endLiveDrag,true);
  document.addEventListener('pointercancel',endLiveDrag,true);
  window.addEventListener?.('blur',()=>{
    liveDrag=null;if(!livePending.length)stopLiveObserver();
  });
  async function readLog(key=boardKey()){
    try{
      const data=await GM.getValue(key,[]);
      return Array.isArray(data)?data.filter(r=>Array.isArray(r.ingredients)&&r.ingredients.length===2&&r.ingredients.every(x=>typeof x==='string')&&typeof r.result==='string'):[];
    }catch{liveStorageError=true;return [];}
  }
  function parseLog(text){
    const recipes=new Map(),errors=[];
    text.split(/\r?\n/).forEach((line,i)=>{
      if(!line.trim())return;
      const m=line.match(/^(.+?)\s*\+\s*(.+?)\s*(?:=|→|->)\s*(.+)$/);
      if(!m||!m[1].trim()||!m[2].trim()||!m[3].trim()) {errors.push(i+1);return;}
      const r={ingredients:[clean(m[1]),clean(m[2])],result:clean(m[3])};
      const key=JSON.stringify([r.ingredients.map(x=>x.toLowerCase()).sort(),r.result.toLowerCase()]);
      recipes.set(key,r);
    });
    return {recipes:[...recipes.values()],errors};
  }
  async function editRecipes(){
    if($('#cic-recipe-dialog'))return;
    const dialog=document.createElement('dialog');dialog.id='cic-recipe-dialog';
    const title=document.createElement('h2');title.textContent='Confirmed recipes';
    const info=document.createElement('p');info.textContent='One recipe per line. Saved on this browser for this board and included in every export.';
    const input=document.createElement('textarea');input.rows=9;input.placeholder='Freezing Fog + Night = Frost';
    const key=boardKey();
    const old=await readLog(key);await liveWrites;const live=await readLive();
    if(key!==boardKey())return;
    const history=document.createElement('details');
    const heading=document.createElement('summary');heading.textContent='Live history ('+live.reduce((n,r)=>n+r.count,0)+' merges / attempts)';
    const log=document.createElement('pre');log.style.cssText='max-height:175px;overflow:auto;white-space:pre-wrap;font-size:12px';
    log.textContent=[...live].sort((a,b)=>String(b.last_seen).localeCompare(String(a.last_seen))).slice(0,30).map(r=>r.ingredients.map(x=>x.name).join(' + ')+' = '+(r.result?.name??'Unresolved')+(r.count>1?' (×'+r.count+')':'')).join('\n')||'No live merges recorded yet. Combine two board items to start.';
    history.append(heading,log);
    input.value=old.map(r=>r.ingredients.join(' + ')+' = '+r.result).join('\n');
    const feedback=document.createElement('div');feedback.setAttribute('role','status');
    const buttons=document.createElement('div');buttons.className='cic-dialog-buttons';
    const cancel=document.createElement('button');cancel.textContent='Cancel';cancel.type='button';
    const save=document.createElement('button');save.textContent='Save recipes';save.type='button';
    cancel.onclick=()=>dialog.close();
    save.onclick=async()=>{
      const {recipes,errors}=parseLog(input.value);
      if(errors.length){feedback.textContent='Check format on line(s): '+errors.join(', ');return;}
      if(boardKey()!==key){feedback.textContent='Board changed. Reopen the recipe log.';return;}
      try{await GM.setValue(key,recipes);dialog.close();show('Saved '+recipes.length+' confirmed recipes.');}
      catch{feedback.textContent='Could not save recipes. Refresh Concepts and try again.';}
    };
    buttons.append(cancel,save);dialog.append(title,info,history,input,feedback,buttons);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    document.body.append(dialog);dialog.showModal();input.focus();
  }
  let pageRecipeCache=null;
  async function pageRecipes(items){
    const key=boardKey(),now=Date.now();
    if(pageRecipeCache?.key===key&&now-pageRecipeCache.time<30000)return pageRecipeCache.rows;
    try{
      const rows=extractPageRecipes(items);
      const old=pageRecipeCache?.key===key?pageRecipeCache.rows:[];
      const map=new Map([...old,...rows].map(r=>[JSON.stringify([r.ingredients,r.result]),r]));
      pageRecipeCache={key,time:now,rows:[...map.values()]};
      return pageRecipeCache.rows;
    }catch{return pageRecipeCache?.key===key?pageRecipeCache.rows:[];}
  }
  function combineRecipes(items, auto, manual, live=[]){
    const ids=new Set(items.map(x=>x.id)), byName=new Map();
    for(const x of items){const key=x.name.toLowerCase();byName.set(key,byName.has(key)?null:x.id);}
    const map=new Map(), unmatched=[];
    function add(ingredients,result,source){
      if(!Array.isArray(ingredients)||ingredients.length!==2||!ingredients.every(id=>ids.has(id))||!ids.has(result))return;
      const pair=[...ingredients].sort(),key=JSON.stringify([pair,result]);
      const existing=map.get(key);
      if(!existing||source==='manual')map.set(key,{ingredients:pair,result,source});
    }
    for(const r of auto)if(r?.source==='page-state')add(r.ingredients,r.result,'page-state');
    for(const r of live)if(r.status==='observed'&&r.result)add(r.ingredients.map(x=>x.id),r.result.id,'live-observed');
    for(const r of manual){
      const ing=r.ingredients.map(x=>byName.get(x.toLowerCase())),result=byName.get(r.result.toLowerCase());
      if(ing.every(Boolean)&&result)add(ing,result,'manual');else unmatched.push(r);
    }
    return {recipes:[...map.values()].sort((a,b)=>a.result.localeCompare(b.result)),unmatched_manual_recipes:unmatched};
  }
  function compactId(id){
    const n=Number(id);
    return Number.isSafeInteger(n)&&String(n)===String(id)?n:String(id);
  }
  function compactReport(report){
    const known=new Map(report.items.map(x=>[x.id,x.name])),extra=new Map();
    const live=report.live_recipe_log,base=live.reduce((min,r)=>{const n=Date.parse(r.first_seen);return Number.isFinite(n)?Math.min(min,n):min;},Infinity);
    const baseTime=Number.isFinite(base)?base:null;
    const time=t=>{const n=Date.parse(t);return baseTime!==null&&Number.isFinite(n)?n-baseTime:t;};
    const observed=[],unresolved=[];
    for(const r of live){
      for(const x of [...r.ingredients,...(r.result?[r.result]:[])])if(!known.has(x.id)||known.get(x.id)!==x.name)extra.set(x.id,x.name);
      const a=compactId(r.ingredients[0].id),b=compactId(r.ingredients[1].id);
      const first=time(r.first_seen),last=time(r.last_seen);
      const row=[a,b,r.result?compactId(r.result.id):(r.reason||'unknown'),r.count,first];
      if(last!==first)row.push(last);
      (r.status==='observed'?observed:unresolved).push(row);
    }
    // Keep manual/page-state provenance even if a recipe also appears in live.
    const other=report.recipes.filter(r=>r.source!=='live-observed').map(r=>[...r.ingredients.map(compactId),compactId(r.result),r.source]);
    const compact={
      schema:'concepts-compact-v3',
      at:report.exported_at,
      expected:report.expected_count,
      verified:report.inventory_verified,
      via:report.inventory_method||'scan',
      note:'Live rows observed; unresolved is not failure. Milliseconds relative to timeBase; omitted lastMs=firstMs.',
      'items[id,name,bestComplexity]':report.items.map(x=>[compactId(x.id),x.name,x.complexity]),
      ...(baseTime!==null?{timeBase:new Date(baseTime).toISOString()}:{}),
      'live[a,b,result,count,firstMs,lastMs?]':observed
    };
    if(unresolved.length)compact['unresolved[a,b,reason,count,firstMs,lastMs?]']=unresolved;
    if(other.length)compact['otherRecipes[a,b,result,source]']=other;
    if(extra.size)compact['extra[id,name]']=[...extra].map(([id,name])=>[compactId(id),name]);
    if(report.unmatched_manual_recipes.length)compact['unmatchedManual[aName,bName,resultName]']=report.unmatched_manual_recipes.map(r=>[...r.ingredients,r.result]);
    if(report.live_storage_warning)compact.storageWarning=true;
    return compact;
  }
  // Chat exports group by best complexity. "53:Steam=1+2,3+4*2" means
  // observed 1+2 -> Steam once and 3+4 -> Steam twice. Keep game IDs stable
  // between snapshots. Only the log export carries per-merge timestamps.
  const itemField='byBestComplexity[id:name=a+b[*count],...|...]';
  const escapeName=name=>name.replace(/[\\|=]/g,'\\$&');
  function chatState(report){
    const rows=new Map(),other={},extra=new Map(),unresolved=[],orphan=[];
    for(const {id,name,complexity} of report.items){
      rows.set(id,{name,complexity,text:id+':'+escapeName(name),pairs:null});
    }
    for(const r of report.live_recipe_log){
      const [left,right]=r.ingredients;
      for(const x of [left,right,r.result]){
        if(x&&rows.get(x.id)?.name!==x.name)extra.set(x.id,x.name);
      }
      const a=compactId(left.id),b=compactId(right.id);
      if(r.status!=='observed'||!r.result){
        unresolved.push([a,b,r.reason||'unknown',r.count]);continue;
      }
      const row=rows.get(r.result.id);
      if(!row){
        orphan.push([a,b,compactId(r.result.id),r.count]);continue;
      }
      const pair=a+'+'+b;
      row.text+=(row.pairs?',':'=')+pair+(r.count>1?'*'+r.count:'');
      (row.pairs??=new Map()).set(pair,r.count);
    }
    // Unresolved attempts never become negative recipes or confirmed results.
    if(unresolved.length)other['unresolved[a,b,reason,count]']=unresolved;
    if(orphan.length)other['otherLive[a,b,result,count]']=orphan;
    if(extra.size)other['extra[id,name]']=[...extra].map(([id,name])=>[compactId(id),name]);
    for(const source of ['page-state','manual']){
      const recipes=report.recipes.filter(r=>r.source===source).map(r=>[...r.ingredients.map(compactId),compactId(r.result)]);
      if(recipes.length)other[source+'[a,b,result]']=recipes;
    }
    if(report.unmatched_manual_recipes.length){
      other['unmatchedManual[aName,bName,resultName]']=report.unmatched_manual_recipes.map(r=>[...r.ingredients,r.result]);
    }
    return {at:report.exported_at,rows,other};
  }
  function chatJSON(report,state,base){
    const groups={},removed=[],counts=[];
    const data={concepts:4,at:state.at,n:state.rows.size,verified:report.inventory_verified&&report.complexity_count===report.count};
    if(!data.verified)data.expected=report.expected_count;
    if(report.live_storage_warning)data.storageWarning=true;
    if(base){
      data.changesSince=base.at;
      for(const id of base.rows.keys())if(!state.rows.has(id))removed.push(compactId(id));
      if(removed.length)data.removeIDs=removed;
    }
    for(const [id,row] of state.rows){
      const prior=base?.rows.get(id);
      if(prior&&prior.complexity===row.complexity){
        if(prior.text===row.text)continue;
        // For an existing result, send changed absolute counts alone when
        // no pair disappeared. A removed pair needs a full row replacement.
        if(prior.name===row.name&&row.pairs&&
          (!prior.pairs||[...prior.pairs.keys()].every(k=>row.pairs.has(k)))){
          for(const [pair,n] of row.pairs){
            if(prior.pairs?.get(pair)!==n)counts.push(pair+'='+id+(n===1?'':'*'+n));
          }
          continue;
        }
      }
      (groups[row.complexity??'?']??=[]).push(row.text);
    }
    const keys=Object.keys(groups);
    for(const k of keys)groups[k]=groups[k].join('|');
    if(keys.length)data[base?'replaceIDs '+itemField:itemField]=groups;
    if(counts.length)data['setLiveCounts[a+b=result[*count]]']=counts.join(' ');
    // Other sections are full replacements when present. [] clears a section.
    for(const k of new Set([...Object.keys(base?.other||{}),...Object.keys(state.other)])){
      if(!base||JSON.stringify(base.other[k])!==JSON.stringify(state.other[k]))data[k]=state.other[k]||[];
    }
    return JSON.stringify(data);
  }
  async function downloadLog(text,kind){
    if(typeof CompressionStream!=='function')throw new Error('Gzip unavailable. Use Copy full JSON in the userscript menu.');
    const stream=new Blob([text],{type:'application/json'}).stream().pipeThrough(new CompressionStream('gzip'));
    const file=await new Response(stream).blob();
    const link=document.createElement('a');
    link.href=URL.createObjectURL(file);
    link.download='concepts-'+kind+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json.gz';
    try{document.body.append(link);link.click();}
    finally{link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);}
    return file.size;
  }
  // Memory only, scoped to this tab and board. No historical inventory is
  // ever used as a scan result. Advance the base only after a successful copy.
  let lastCopy=null;
  async function deliver(mode,report,key,complete){
    let text,label,hint='',state=null;
    if(mode==='small-gzip'){
      text=chatJSON(report,chatState(report),null);
      return {label:'Inventory download',bytes:await downloadLog(text,'inventory')};
    }
    if(mode==='gzip'||mode==='legacy'){
      text=JSON.stringify(compactReport(report));
      if(mode==='gzip')return {label:'Gzip download',bytes:await downloadLog(text,'log')};
      label='Full JSON copied';
    }else{
      state=chatState(report);
      const base=mode==='changes'&&complete&&lastCopy?.key===key?lastCopy.state:null;
      text=chatJSON(report,state,base);
      label=base?'Changes copied':'Inventory copied';
      if(base)hint='Paste after the previous export in the same chat.';
      else if(mode==='changes'&&complete)hint='First copy for this board. Next time, Changes copies only updates.';
    }
    await copyToClipboard(text);
    if(state)lastCopy=complete?{key,state}:null;
    else lastCopy=null;
    return {label,hint,bytes:new TextEncoder().encode(text).length};
  }

  async function copyToClipboard(text) {
    // The userscript clipboard API is not dependent on short-lived click activation.
    try {
      await GM.setClipboard(text,'text');
      return;
    } catch {}
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {}
    // Older browsers or local clipboard restrictions may require the legacy
    // copy path. Preserve the user's focus and selection.
    const previous = document.activeElement;
    const selection = document.getSelection();
    const ranges = [];
    if (selection) {
      for (let i=0;i<selection.rangeCount;i++) ranges.push(selection.getRangeAt(i).cloneRange());
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly','');
    area.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    document.body.append(area);
    let ok = false;
    try {
      area.focus({preventScroll:true});
      area.select();
      ok = document.execCommand('copy');
    } finally {
      area.remove();
      try { previous?.focus?.({preventScroll:true}); } catch {}
      try {
        if (selection) {
          selection.removeAllRanges();
          for (const range of ranges) selection.addRange(range);
        }
      } catch {}
    }
    if (!ok) throw new Error('Clipboard unavailable. Keep Concepts active and try again.');
  }
  async function readInventory(side,key,style,searchState){
    const direct=searchState.oldSearch?null:tryDirect(side);
    if(direct)return {entries:direct,verified:true,after:direct.size,method:'ui-data'};
    await enableComplexity(side,style);
    assertBoard(side,key);
    const {input,oldSearch}=searchState;
    if(oldSearch){
      const el=list(side),prev=el&&windowKey(el);
      setSearch(input,'');searchState.cleared=true;
      await waitDOM(side,()=>list(side)&&windowKey(list(side))!==prev,330,rowChanges);
      if(input.value!=='')throw new Error('Clear the Knowledge search and try again.');
    }
    const before=total(side);
    let {entries,method}=await quickSweep(side,style.enabled,key);
    let after=total(side);
    let verified=before!==null&&before===after&&entries.size===after;
    if(!verified||(style.enabled&&[...entries.values()].some(x=>x.complexity===null))){
      // Never fill gaps with an earlier inventory. Re-read in normal windows.
      await frame();
      assertBoard(side,key);
      const retryBefore=total(side);
      const retry=await retrySweep(side,style.enabled,key);
      const retryAfter=total(side);
      const retryVerified=retryBefore!==null&&retryBefore===retryAfter&&retry.size===retryAfter;
      if(retryVerified||!verified){
        entries=retry;after=retryAfter;verified=retryVerified;method='retry';
      }
    }
    assertBoard(side,key);
    if(verified&&style.enabled)calibrateDirect(side,entries);
    return {entries,verified,after,method};
  }
  async function run(mode){
    const started=performance.now(),side=sidebar(),key=boardKey(),historyKey=liveKey();
    if(!side||!onBoard())throw new Error('Open your Concepts board first.');
    if(lastCopy&&lastCopy.key!==key)lastCopy=null;
    const input=$('#concept-search',side);
    const searchState={input,oldSearch:input?.value||'',cleared:false};
    const oldScroll=list(side)?.scrollTop||0;
    const style={enabled:false,changed:false,original:null,preexisting:false};
    let warning='',message='',result;
    const manualPromise=readLog(key);
    const pendingWrites=liveWrites;
    const historyPromise=pendingWrites.then(()=>readLive(historyKey));
    try{
      const {entries,after,verified,method}=await readInventory(side,key,style,searchState);
      const scanMs=performance.now()-started;
      if(!entries.size)throw new Error('No concepts found. Open Knowledge and try again.');
      const items=[...entries.values()].sort((a,b)=>compareNames(a.name,b.name));
      const complexities=items.filter(x=>x.complexity!==null).length;
      const [auto,manual,history]=await Promise.all([pageRecipes(items),manualPromise,historyPromise]);
      const live=pendingWrites===liveWrites?history:await liveWrites.then(()=>readLive(historyKey));
      assertBoard(side,key);
      const recipes=combineRecipes(items,auto,manual,live);
      updateLiveCount($('#cic-recipe-log'),live);
      const report={
        exported_at:new Date().toISOString(),count:items.length,expected_count:after,
        inventory_verified:verified&&total(side)===after,inventory_method:method,
        complexity_count:complexities,recipe_count:recipes.recipes.length,
        live_merge_count:live.reduce((n,r)=>n+(r.status==='observed'?r.count:0),0),
        live_unresolved_count:live.reduce((n,r)=>n+(r.status==='unresolved'?r.count:0),0),
        live_storage_warning:liveStorageError,live_recipe_log:live,items,
        recipes:recipes.recipes,unmatched_manual_recipes:recipes.unmatched_manual_recipes
      };
      const complete=report.inventory_verified&&complexities===items.length&&!liveStorageError;
      const output=await deliver(mode,report,key,complete);
      const ms=Math.round(performance.now()-started);
      message=output.label+' · '+items.length+'/'+(after??'?')+' items · '+report.recipe_count+' recipes\n'+
        output.bytes.toLocaleString()+' bytes · '+method+' '+Math.round(scanMs)+' ms · '+ms+' ms total'+
        (complete?'':'\nPartial export. '+(liveStorageError?'Check recipe storage.':complexities+' complexity values available.'))+
        (output.hint?'\n'+output.hint:'');
      show(message,complete?'complete':'partial');
      result={status:complete?'complete':'partial',count:items.length,expected:after,copied:!mode.endsWith('gzip')};
    }finally{
      try{
        if(boardKey()===key&&side===sidebar()){
          try{await restoreStyle(side,style);}
          catch{warning=' Check your Knowledge display.';}
          if(searchState.cleared&&input.isConnected){
            const el=list(side),prev=el&&windowKey(el);
            setSearch(input,searchState.oldSearch);
            await waitDOM(side,()=>list(side)&&windowKey(list(side))!==prev,330,rowChanges);
          }
          const restored=list(side);
          if(restored?.isConnected&&restored.scrollTop!==oldScroll)restored.scrollTop=oldScroll;
        }
      }catch{warning=' Check your Knowledge display and filter.';}
      label(result?(result.status==='complete'?(result.copied?'Copied ':'Saved ')+result.count+' ✓':'Partial: '+result.count):'Try again');
    }
    if(warning)show(message+warning,'partial');
    return {...result,message:message+warning};
  }
  function start(mode='full') {
    if(running)return running;
    clearTimeout(buttonTimer);
    label('Reading…',true);
    running=run(mode).catch(error=>{
      const message=error.message||String(error);
      label('Try again');
      show(message,'error');
      return {status:'error',message};
    }).finally(()=>{
      running=null;
      buttonTimer=setTimeout(()=>label('Copy inventory'),2200);
    });
    return running;
  }
  document.addEventListener('keydown',event => {
    if (event.repeat || !(event.ctrlKey || event.metaKey) || !event.shiftKey ||
        event.altKey || event.code !== 'KeyY' || !sidebar() || $('#cic-recipe-dialog')) return;
    event.preventDefault();
    event.stopPropagation();
    void start();
  },true);
  mount();
  setInterval(mount, 900);
  GM_registerMenuCommand('Copy Concepts inventory',()=>void start());
  GM_registerMenuCommand('Copy changes since last inventory',()=>void start('changes'));
  GM_registerMenuCommand('Copy full JSON with timestamps (v3)',()=>void start('legacy'));
  GM_registerMenuCommand('Download compact inventory (.json.gz)',()=>void start('small-gzip'));
  GM_registerMenuCommand('Download full JSON with timestamps (.gz)',()=>void start('gzip'));
})();
