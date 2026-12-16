import test from 'node:test';
import assert from 'node:assert/strict';
import { allocateInventory, getDishShortages, getShoppingNeeds, getRestockAmount, consumeDish, getAvailableStock, getPhysicalStock, getFridgeFoods } from '../public/v08/inventory.js';

test('allocates one shared stock pool across dishes in order', () => {
  const foods=[{name:'大辣椒',qty:2}];
  const dishes=[{id:'a',items:[{food:'大辣椒',qty:1.5}]},{id:'b',items:[{food:'大辣椒',qty:2}]},{id:'c',items:[{food:'大辣椒',qty:1}]}];
  const a=allocateInventory(dishes,foods);
  assert.equal(a.get('a').get('大辣椒'),1.5);
  assert.equal(a.get('b').get('大辣椒'),0.5);
  assert.equal(a.get('c').get('大辣椒'),0);
  assert.equal(getDishShortages(dishes[0],a.get('a')).length,0);
  assert.equal(getDishShortages(dishes[1],a.get('b')).length,1);
});
test('shopping uses aggregate demand, not a default one portion', () => {
  const dishes=[{id:'a',items:[{food:'辣椒',qty:5}]},{id:'b',items:[{food:'辣椒',qty:2.5}]}];
  const foods=[{name:'辣椒',qty:2}];
  assert.deepEqual(getShoppingNeeds(dishes,foods,[]),['辣椒']);
  assert.equal(getRestockAmount('辣椒',dishes,foods),5.5);
});
test('restock removes deficit and makes all planned dishes available', () => {
  const dishes=[{id:'a',items:[{food:'牛腩',qty:1.5}]},{id:'b',items:[{food:'牛腩',qty:2}]}];
  const foods=[{name:'牛腩',qty:0}];
  const add=getRestockAmount('牛腩',dishes,foods);
  foods[0].qty+=add;
  const allocation=allocateInventory(dishes,foods);
  assert.equal(getDishShortages(dishes[0],allocation.get('a')).length,0);
  assert.equal(getDishShortages(dishes[1],allocation.get('b')).length,0);
  assert.deepEqual(getShoppingNeeds(dishes,foods,[]),[]);
});
test('a zero-stock food is still a shopping need when recipes require it', () => {
  const dishes=[{id:'a',items:[{food:'番茄',qty:1}]}];
  assert.deepEqual(getShoppingNeeds(dishes,[{name:'番茄',qty:0}],[]),['番茄']);
});
test('manual shopping entries survive derived shopping recalculation', () => {
  assert.deepEqual(getShoppingNeeds([],[],['纸巾']),['纸巾']);
});

test('consume is atomic: insufficient stock changes nothing', () => {
  const dishes=[{id:'a',items:[{food:'辣椒',qty:2}]},{id:'b',items:[{food:'辣椒',qty:3}]}];
  const foods=[{name:'辣椒',qty:2.5}];
  const result=consumeDish(dishes[1],dishes,foods);
  assert.equal(result.ok,false);
  assert.equal(foods[0].qty,2.5);
});
test('consuming an available dish deducts from the shared pool for all remaining dishes', () => {
  const dishes=[{id:'a',items:[{food:'土豆',qty:1}]},{id:'b',items:[{food:'土豆',qty:1.5}]}];
  const foods=[{name:'土豆',qty:2.5}];
  const result=consumeDish(dishes[0],dishes,foods);
  assert.equal(result.ok,true);
  assert.equal(foods[0].qty,1.5);
  const remaining=allocateInventory([dishes[1]],foods);
  assert.equal(getDishShortages(dishes[1],remaining.get('b')).length,0);
});

test('fridge shows only unreserved available stock', () => {
  const dishes=[{id:'a',items:[{food:'鸡蛋',qty:2}]}];
  assert.equal(getAvailableStock('鸡蛋',dishes,[{name:'鸡蛋',qty:2}]),0);
  assert.equal(getAvailableStock('鸡蛋',dishes,[{name:'鸡蛋',qty:3}]),1);
});

test('after eating one dish, remaining recipes can recreate a shopping deficit', () => {
  const dishes=[{id:'a',items:[{food:'青椒',qty:1}]},{id:'b',items:[{food:'青椒',qty:1.5}]}];
  const foods=[{name:'青椒',qty:2}];
  assert.equal(consumeDish(dishes[0],dishes,foods).ok,true);
  assert.equal(foods[0].qty,1);
  assert.deepEqual(getShoppingNeeds([dishes[1]],foods,[]),['青椒']);
});

test('fridge displays remaining stock after recipe reservations', () => {
  const foods=[{name:'大辣椒',qty:5.5}];
  const dishes=[{id:'a',items:[{food:'大辣椒',qty:4.5}]}];
  assert.equal(getPhysicalStock('大辣椒',foods),5.5);
  assert.equal(getAvailableStock('大辣椒',dishes,foods),1);
  assert.deepEqual(getFridgeFoods(foods,dishes).map(food=>food.name),['大辣椒']);
});
test('fridge hides an ingredient when all physical stock is reserved', () => {
  const foods=[{name:'大辣椒',qty:4.5}];
  const dishes=[{id:'a',items:[{food:'大辣椒',qty:4.5}]}];
  assert.equal(getAvailableStock('大辣椒',dishes,foods),0);
  assert.deepEqual(getFridgeFoods(foods,dishes),[]);
});
test('deleting a recipe releases reserved stock back to fridge availability', () => {
  const foods=[{name:'大辣椒',qty:5.5}];
  const dishes=[{id:'a',items:[{food:'大辣椒',qty:4.5}]}];
  assert.equal(getAvailableStock('大辣椒',dishes,foods),1);
  assert.equal(getAvailableStock('大辣椒',[],foods),5.5);
});
test('purchasing one missing portion updates visible physical inventory from four to five', () => {
  const foods=[{name:'大辣椒',qty:4}];
  const dishes=[{id:'a',items:[{food:'大辣椒',qty:5}]}];
  const add=getRestockAmount('大辣椒',dishes,foods);
  assert.equal(add,1);
  foods[0].qty+=add;
  assert.equal(getPhysicalStock('大辣椒',foods),5);
  assert.deepEqual(getShoppingNeeds(dishes,foods,[]),[]);
  assert.equal(getDishShortages(dishes[0],allocateInventory(dishes,foods).get('a')).length,0);
});
test('purchased stock is physically added but hidden when fully reserved by a recipe', () => {
  const foods=[];
  const dishes=[{id:'a',items:[{food:'大辣椒',qty:5}]}];
  const add=getRestockAmount('大辣椒',dishes,foods);
  assert.equal(add,5);
  foods.push({name:'大辣椒',qty:add});
  assert.equal(getPhysicalStock('大辣椒',foods),5);
  assert.equal(getAvailableStock('大辣椒',dishes,foods),0);
  assert.deepEqual(getFridgeFoods(foods,dishes),[]);
  assert.equal(getDishShortages(dishes[0],allocateInventory(dishes,foods).get('a')).length,0);
  assert.deepEqual(getShoppingNeeds(dishes,foods,[]),[]);
});

test('eating a recipe consumes its quantity and leaves the correct fridge remainder', () => {
  const foods=[{name:'大辣椒',qty:5.5}];
  const dishes=[{id:'a',items:[{food:'大辣椒',qty:4.5}]}];
  const result=consumeDish(dishes[0],dishes,foods);
  assert.deepEqual(result,{ok:true,shortages:[]});
  assert.equal(foods[0].qty,1);
  assert.equal(getAvailableStock('大辣椒',[],foods),1);
});
test('eating one recipe can consume physical stock even when another recipe was allocated first', () => {
  const foods=[{name:'青椒',qty:3}];
  const dishes=[{id:'first',items:[{food:'青椒',qty:2}]},{id:'second',items:[{food:'青椒',qty:1.5}]}];
  const result=consumeDish(dishes[1],dishes,foods);
  assert.equal(result.ok,true);
  assert.equal(foods[0].qty,1.5);
  assert.equal(getDishShortages(dishes[0],allocateInventory([dishes[0]],foods).get('first')).length,1);
});
test('eating fails atomically when physical stock is below the selected recipe quantity', () => {
  const foods=[{name:'大辣椒',qty:4.49}];
  const dishes=[{id:'a',items:[{food:'大辣椒',qty:4.5}]}];
  const result=consumeDish(dishes[0],dishes,foods);
  assert.equal(result.ok,false);
  assert.equal(foods[0].qty,4.49);
  assert.equal(result.shortages[0].qty,0.01);
});
