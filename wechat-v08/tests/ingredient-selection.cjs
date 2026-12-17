const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const root=process.env.FRIDGE_TEST_ROOT || path.resolve(__dirname,'../miniprogram');
const script=fs.readFileSync(path.join(root,'pages/home/index.js'),'utf8');
const template=fs.readFileSync(path.join(root,'pages/home/index.wxml'),'utf8');
const inventory=require(path.join(root,'lib/inventory.js'));
function create(){let p;vm.runInNewContext(script,{require:()=>inventory,Page:x=>p=x,wx:{getStorageSync:()=>null,setStorageSync(){},showToast(){}},Date,Math,JSON});p.data=JSON.parse(JSON.stringify(p.data));p.setData=function(patch){for(const [key,value]of Object.entries(patch)){const keys=key.replace(/\[(\d+)\]/g,'.$1').split('.');let o=this.data;for(let i=0;i<keys.length-1;i++){const k=keys[i];if(o[k]==null)o[k]=/^\d+$/.test(keys[i+1])?[]:{};o=o[k];}o[keys.at(-1)]=value;}};p.onLoad();p.state.foods=Array.from({length:30},(_,i)=>({id:'f'+i,name:'食材'+i,qty:5,createdAt:new Date().toISOString()}));p.refresh();p.openDish(event({}));return p;}
function event(dataset){return{currentTarget:{dataset}};}
const optionTag=template.match(/<button\b[^>]*wx:for="{{foodOptions}}"[^>]*>/)?.[0];
function renderedOptionEvent(row,option){assert(optionTag,'dropdown option binding exists');const alias=optionTag.match(/wx:for-index="([^"]+)"/)?.[1]||'index';const scope={index:row};scope[alias]=option;const expression=optionTag.match(/data-index="{{(\w+)}}"/)[1];return event({index:scope[expression],food:'食材'+option});}
test('30 inventory options always select into the single ingredient row',()=>{for(let i=0;i<30;i++){const p=create();p.toggleDropdown(event({index:0}));p.chooseFood(renderedOptionEvent(0,i));assert.equal(p.data.draft.items.length,1,'option '+i+' must not create rows');assert.equal(p.data.draft.items[0].food,'食材'+i);assert.equal(p.data.draft.items[0].qty,.5);assert(!JSON.stringify(p.data.draft.items).includes('null'));}});
test('second ingredient row is independent of option index',()=>{const p=create();p.rowAdd();p.toggleDropdown(event({index:1}));p.chooseFood(renderedOptionEvent(1,29));assert.equal(p.data.draft.items.length,2);assert.equal(p.data.draft.items[1].food,'食材29');assert.equal(p.data.draft.items[0].food,'');});
test('stale or malformed selection and stepper events cannot extend rows',()=>{const p=create();for(const index of [-1,30,'bad',undefined,1.5]){p.chooseFood(event({index,food:'食材29'}));p.rowStep(event({index,delta:.5}));p.toggleRow(event({index}));p.rowRemove(event({index}));p.toggleDropdown(event({index}));}p.chooseFood(event({index:0,food:'不存在'}));p.rowStep(event({index:0,delta:'bad'}));assert.equal(p.data.draft.items.length,1);assert.equal(p.data.draft.items[0].food,'');assert.equal(p.data.draft.items[0].qty,.5);});
test('duplicate selection blocked; save and reopen keep finite quantities',()=>{const p=create();p.chooseFood(event({index:0,food:'食材29'}));p.rowAdd();p.chooseFood(event({index:1,food:'食材29'}));assert.equal(p.data.draft.items[1].food,'');p.data.draft.name='测试菜';p.saveDish();assert.equal(p.state.dishes.length,1);p.openDish(event({id:p.state.dishes[0].id}));assert.equal(p.data.draft.items.length,1);assert.equal(p.data.draft.items[0].qty,.5);});
