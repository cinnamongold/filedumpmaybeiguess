// ==UserScript==
// @name         Concepts Inventory Copier
// @namespace    https://github.com/cinnamongold/filedumpmaybeiguess/concepts-inventory-copier
// @version      2.2.0
// @description  Copy verified Concepts inventory, actual complexity, and available recipes as JSON.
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
  if (globalThis.__cicUserscriptV22Installed) return;
  globalThis.__cicUserscriptV22Installed = true;
  GM_addStyle('#cic-copy-inventory {\n  display: block;\n  margin: 8px auto 0;\n  border: 1px solid #8290a355;\n  border-radius: 8px;\n  background: #8290a315;\n  color: inherit;\n  padding: 5px 11px;\n  font: 600 12px/1.4 system-ui, sans-serif;\n  cursor: pointer;\n  transition: background 140ms, opacity 140ms;\n}\n#cic-copy-inventory:hover { background: #8290a330; }\n#cic-copy-inventory:disabled { cursor: progress; opacity: .75; }\n#cic-copy-inventory:focus-visible { outline: 2px solid #60a5fa; outline-offset: 2px; }\n#cic-toast {\n  position: fixed;\n  left: 16px;\n  bottom: 16px;\n  z-index: 2147483647;\n  max-width: min(360px, calc(100vw - 32px));\n  padding: 12px 15px;\n  border: 1px solid #64748b;\n  border-radius: 12px;\n  background: #16202d;\n  color: #f1f5f9;\n  box-shadow: 0 8px 32px #0005;\n  font: 13px/1.5 system-ui, sans-serif;\n  white-space: pre-wrap;\n  pointer-events: none;\n}\n#cic-toast[data-level="complete"] { border-color: #22c55e; }\n#cic-toast[data-level="partial"] { border-color: #eab308; }\n#cic-toast[data-level="error"] { border-color: #f87171; }\n\n#cic-controls { display: flex; align-items: center; justify-content: center; gap: 6px; margin: 8px 0 0; }\n#cic-controls #cic-copy-inventory, #cic-recipe-log { margin: 0; }\n#cic-recipe-log {\n  border: 1px solid #8290a355;\n  border-radius: 8px;\n  padding: 5px 9px;\n  color: inherit;\n  background: transparent;\n  font: 600 12px/1.4 system-ui,sans-serif;\n  cursor: pointer;\n}\n#cic-recipe-log:hover { background: #8290a330; }\n#cic-recipe-dialog {\n  position: fixed; inset: 0; margin: auto; width: min(500px, calc(100vw - 32px));\n  padding: 20px; border: 1px solid #8290a355; border-radius: 14px;\n  background: #18232f; color: #f4f6f8; box-shadow: 0 12px 50px #0007;\n  font: 14px/1.5 system-ui,sans-serif;\n}\n#cic-recipe-dialog::backdrop { background: #0007; }\n#cic-recipe-dialog h2 { font-size: 19px; font-weight: 700; margin: 0 0 6px; }\n#cic-recipe-dialog p { color: #cbd5e1; margin: 0 0 12px; }\n#cic-recipe-dialog textarea { box-sizing:border-box;width:100%;resize:vertical;padding:10px;border-radius:8px;border:1px solid #526377;background:#0f1720;color:#fff;font:13px/1.6 ui-monospace,monospace; }\n#cic-recipe-dialog .cic-dialog-buttons { display:flex;justify-content:flex-end;gap:8px;margin-top:12px; }\n#cic-recipe-dialog button { border:1px solid #526377;border-radius:8px;padding:7px 12px;background:#29394a;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer; }\n#cic-recipe-dialog button:last-child { background:#60c4a7;color:#10251e;border-color:#60c4a7; }\n#cic-recipe-dialog [role=status] { color:#fda4af; }\n');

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
      function recipeWalk(value,context=null,depth=0) {
        if (!value || typeof value!=='object' || depth>7 || recipeBudget--<=0 || seenRecipe.has(value))return;
        seenRecipe.add(value);
        if(Array.isArray(value)) {
          // A pair under an explicit result-keyed recipe collection.
          if(context && value.length===2 && resolve(value[0]) && resolve(value[1]))add(value[0],value[1],context);
          for(const v of value.slice(0,12000))recipeWalk(v,context,depth+1);
          return;
        }
        if(isMap(value)) {
          for(const [k,v] of value){
            if(recipeBudget<=0)break;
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
          if(recipeBudget<=0)break;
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
        if(!obj||typeof obj!=='object'||depth>10||budget--<=0||seen.has(obj))return;
        seen.add(obj);
        if(isMap(obj)){
          for(const v of obj.values()){if(budget<=0)break;walk(v,depth+1);}
          return;
        }
        if(Array.isArray(obj)){for(const v of obj.slice(0,12000)){if(budget<=0)break;walk(v,depth+1);}return;}
        if(!plain(obj))return;
        explicit(obj,null);
        const context=resolve(own(obj,'conceptId'))||resolve(own(obj,'id'));
        for(const k of nativeKeys(obj)) {
          if(budget<=0)break;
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
  const clean = text => String(text || '').replace(/\s+/g, ' ').trim();
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
  const frame = () => new Promise(resolve => {
    let settled = false;
    const finish = () => { if (!settled) { settled = true; clearTimeout(timer); resolve(); } };
    const timer = setTimeout(finish, 100);
    requestAnimationFrame(finish);
  });
  async function settle(delay = 0) {
    await frame();
    await frame();
    if (delay) await pause(delay);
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
        const badge = [...chip.children].find(x => x.classList.contains('font-mono'));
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
      button.disabled = disabled;
    }
  }
  function mount() {
    const side = sidebar();
    const header = side?.firstElementChild;
    if (!header || !/Knowledge/i.test(header.textContent) || $('#' + BUTTON_ID, side)) return;
    const btn = document.createElement('button');
    btn.id = BUTTON_ID;
    btn.type = 'button';
    btn.textContent = running ? 'Copying…' : 'Copy inventory (JSON)';
    btn.disabled = Boolean(running);
    btn.title = 'Copy inventory, complexity and available recipes as JSON (Ctrl+Shift+Y)';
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
    recipeBtn.title = 'Add or edit your confirmed ingredient combinations';
    recipeBtn.addEventListener('click',event=>{ event.preventDefault(); event.stopPropagation(); if (!running) void editRecipes(); });
    controls.append(btn,recipeBtn);
    header.append(controls);
  }
  // A lightweight periodic check handles single-page navigation without watching
  // hundreds of virtual-list mutations per scroll.
  mount();
  setInterval(mount, 900);

  async function sweep(side, withComplexity, delay = 0, fraction = .78) {
    const entries = new Map();
    let el = list(side);
    if (!el) throw new Error('Open the Knowledge list first.');
    if (!el.clientHeight) throw new Error('Open the Knowledge sidebar first.');
    el.scrollTop = 0;
    await settle(delay);
    capture(el, entries, withComplexity);
    const expected = total(side);
    let steps = 0;
    while (steps++ < 3000) {
      if (!el.isConnected || sidebar() !== side) throw new Error('Knowledge list changed. Try copying again.');
      const max = Math.max(0, el.scrollHeight - el.clientHeight);
      const here = el.scrollTop;
      if (expected !== null && entries.size === expected) break;
      if (here >= max - 1) break;
      const next = Math.min(max, here + Math.max(24, Math.floor(el.clientHeight * fraction)));
      el.scrollTop = next;
      await settle(delay);
      capture(el, entries, withComplexity);
      label(expected === null ? 'Copying ' + entries.size + '…' : 'Copying ' + entries.size + '/' + expected + '…', true);
      if (el.scrollTop <= here) break;
    }
    await settle(delay);
    capture(el, entries, withComplexity);
    return entries;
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
    const start=Date.now();
    while(Date.now()-start<timeout) { const value=fn(); if(value)return value; await pause(35); }
    return null;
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
    const close=closeControl();
    if(close) {close.click();await settle(100);}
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
  async function readLog(){
    try{
      const key=boardKey();
      const data=await GM.getValue(key,[]);
      return Array.isArray(data)?data.filter(r=>Array.isArray(r.ingredients)&&r.ingredients.length===2&&r.ingredients.every(x=>typeof x==='string')&&typeof r.result==='string'):[];
    }catch{return [];}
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
    const old=await readLog();input.value=old.map(r=>r.ingredients.join(' + ')+' = '+r.result).join('\n');
    const feedback=document.createElement('div');feedback.setAttribute('role','status');
    const buttons=document.createElement('div');buttons.className='cic-dialog-buttons';
    const cancel=document.createElement('button');cancel.textContent='Cancel';cancel.type='button';
    const save=document.createElement('button');save.textContent='Save recipes';save.type='button';
    cancel.onclick=()=>dialog.close();
    save.onclick=async()=>{
      const {recipes,errors}=parseLog(input.value);
      if(errors.length){feedback.textContent='Check format on line(s): '+errors.join(', ');return;}
      try{await GM.setValue(boardKey(),recipes);dialog.close();show('Saved '+recipes.length+' confirmed recipes.');}
      catch{feedback.textContent='Could not save recipes. Refresh Concepts and try again.';}
    };
    buttons.append(cancel,save);dialog.append(title,info,input,feedback,buttons);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    document.body.append(dialog);dialog.showModal();input.focus();
  }
  async function pageRecipes(items){
    // Read only recipe-shaped data reachable from this game's UI; if sandbox
    // isolation or a site update hides it, return an empty list.
    try { return extractPageRecipes(items); } catch { return []; }
  }
  function combineRecipes(items, auto, manual){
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
    for(const r of manual){
      const ing=r.ingredients.map(x=>byName.get(x.toLowerCase())),result=byName.get(r.result.toLowerCase());
      if(ing.every(Boolean)&&result)add(ing,result,'manual');else unmatched.push(r);
    }
    return {recipes:[...map.values()].sort((a,b)=>a.result.localeCompare(b.result)),unmatched_manual_recipes:unmatched};
  }
  function serialize(report){
    // Legal, human-readable JSON; one row per line for convenient file parsing.
    const lines=['{'];
    const entries=Object.entries(report);
    entries.forEach(([key,value],i)=>{
      const comma=i===entries.length-1?'':',';
      if(Array.isArray(value)){
        lines.push('  '+JSON.stringify(key)+': [');
        value.forEach((row,j)=>lines.push('    '+JSON.stringify(row)+(j===value.length-1?'':',')));
        lines.push('  ]'+comma);
      }else lines.push('  '+JSON.stringify(key)+': '+JSON.stringify(value)+comma);
    });
    lines.push('}');
    return lines.join('\n')+'\n';
  }
  async function copyToClipboard(text) {
    // Tampermonkey's API is not dependent on short-lived click activation.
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
  async function run() {
    const side = sidebar();
    if (!side) throw new Error('Open your Concepts board first.');
    const input = $('#concept-search', side);
    const oldSearch = input?.value || '';
    const oldScroll = list(side)?.scrollTop || 0;
    const style={enabled:false,changed:false,original:null,preexisting:false};
    let cleared = false, report = null, warning='';
    try {
      await enableComplexity(side,style);
      if (oldSearch) {
        setSearch(input, '');
        cleared = true;
        await settle(300);
        if (input.value !== '') throw new Error('Clear the Knowledge search and try again.');
      }
      const before = total(side);
      let entries = await sweep(side,style.enabled);
      let after = total(side);
      let verified = before !== null && before === after && entries.size === after;
      if(!verified || (style.enabled && [...entries.values()].some(x=>x.complexity===null))){
        const retryBefore = total(side);
        const retry = await sweep(side,style.enabled,35,.55);
        const retryAfter = total(side);
        const retryVerified=retryBefore!==null&&retryBefore===retryAfter&&retry.size===retryAfter;
        // Prefer a complete fresh pass; don't combine potentially stale membership.
        if(retryVerified || !verified){entries=retry;after=retryAfter;verified=retryVerified;}
      }
      if (!entries.size) throw new Error('No concepts found. Open Knowledge and try again.');
      const items=[...entries.values()].sort((a,b)=>a.name.localeCompare(b.name,'en',{sensitivity:'base'}));
      const complexities=items.filter(x=>x.complexity!==null).length;
      label('Reading recipes…',true);
      const auto=await pageRecipes(items), manual=await readLog();
      const recipes=combineRecipes(items,auto,manual);
      report={
        schema:'concepts-inventory-v2',
        exported_at:new Date().toISOString(),
        count:items.length,
        expected_count:after,
        inventory_verified:verified,
        complexity_count:complexities,
        complexity_definition:'Board best complexity shown by Concepts; null means unavailable.',
        recipe_count:recipes.recipes.length,
        recipe_note:'Ingredients and result reference item IDs. Page-state recipes are best effort, not a complete history. Manual recipes are user-confirmed.',
        items,
        recipes:recipes.recipes,
        unmatched_manual_recipes:recipes.unmatched_manual_recipes
      };
    }finally {
      try {await restoreStyle(side,style);}catch{warning=' Display preference could not be restored automatically.';}
      if (cleared && input.isConnected) {
        setSearch(input, oldSearch);
        await settle(300);
      }
      const restored = list(side);
      if (restored?.isConnected) restored.scrollTop = oldScroll;
    }
    await copyToClipboard(serialize(report));
    const complete=report.inventory_verified&&report.complexity_count===report.count;
    const message=(complete?'Copied: ':'Partial inventory copied: ')+report.count+'/'+(report.expected_count??'?')+' concepts, '+report.complexity_count+' complexities, '+report.recipe_count+' recipes. Paste into ChatGPT with Ctrl+V.'+warning;
    label(complete?'Copied '+report.count+' ✓':'Partial: '+report.count);
    show(message,complete?'complete':'partial');
    return {status:complete?'complete':'partial',count:report.count,expected:report.expected_count,message,copied:true};
  }
  function start() {
    if (running) return running;
    clearTimeout(buttonTimer);
    label('Copying inventory…', true);
    running = run().catch(error => {
      const message = error.message || String(error);
      label('Try again');
      show(message, 'error');
      return {status:'error', message};
    }).finally(() => {
      running = null;
      buttonTimer = setTimeout(() => label('Copy inventory (JSON)'), 3000);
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
  GM_registerMenuCommand('Copy Concepts inventory',() => void start());
})();
