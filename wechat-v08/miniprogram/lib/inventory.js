function allocateInventory(dishes, foods) {
  const remaining = new Map(foods.map(food => [food.name, Math.max(0, Number(food.qty) || 0)]));
  const allocations = new Map();
  for (const dish of dishes) {
    const perFood = new Map();
    for (const item of dish.items || []) {
      const need = Math.max(0, Number(item.qty) || 0);
      const free = remaining.get(item.food) || 0;
      const allocated = Math.min(free, need);
      perFood.set(item.food, (perFood.get(item.food) || 0) + allocated);
      remaining.set(item.food, Math.max(0, free - allocated));
    }
    allocations.set(dish.id, perFood);
  }
  return allocations;
}
function getPhysicalStock(name, foods) {
  return Math.max(0, Number(foods.find(food => food.name === name)?.qty) || 0);
}
function getFridgeFoods(foods, dishes = []) {
  return foods.filter(food => getAvailableStock(food.name, dishes, foods) > 0);
}
function getAvailableStock(name, dishes, foods) {
  const total = Math.max(0, Number(foods.find(food => food.name === name)?.qty) || 0);
  const allocations = allocateInventory(dishes, foods);
  const reserved = [...allocations.values()].reduce((sum, perFood) => sum + (perFood.get(name) || 0), 0);
  return Math.max(0, Math.round((total - reserved) * 100) / 100);
}
function getDishShortages(dish, allocation) {
  const demand = new Map();
  for (const item of dish.items || []) demand.set(item.food, (demand.get(item.food) || 0) + Math.max(0, Number(item.qty) || 0));
  return [...demand].filter(([food, qty]) => (allocation.get(food) || 0) + 1e-9 < qty).map(([food, qty]) => ({ food, qty }));
}
function consumeDish(dish, dishes, foods) {
  // Eating consumes physical stock, not the recipe's current reservation slot.
  // Other recipes are reallocated after the completed dish is removed.
  const demand = new Map();
  for (const item of dish.items || []) {
    if (!item.food) continue;
    demand.set(item.food, (demand.get(item.food) || 0) + Math.max(0, Number(item.qty) || 0));
  }
  const shortages = [];
  for (const [name, qty] of demand) {
    const food = foods.find(item => item.name === name);
    const stock = Math.max(0, Number(food?.qty) || 0);
    if (!food || stock + 1e-9 < qty) shortages.push({ food: name, qty: Math.max(0, Math.round((qty - stock) * 100) / 100) });
  }
  if (shortages.length) return { ok: false, shortages };
  for (const [name, qty] of demand) {
    const food = foods.find(item => item.name === name);
    food.qty = Math.round((Number(food.qty) - qty) * 100) / 100;
  }
  return { ok: true, shortages: [] };
}
function getShoppingNeeds(dishes, foods, currentShopping = []) {
  const recipeNames = new Set(dishes.flatMap(dish => (dish.items || []).map(item => item.food).filter(Boolean)));
  const manual = currentShopping.filter(name => !recipeNames.has(name));
  const stock = new Map(foods.map(food => [food.name, Math.max(0, Number(food.qty) || 0)]));
  const demand = new Map();
  for (const dish of dishes) for (const item of dish.items || []) {
    if (item.food) demand.set(item.food, (demand.get(item.food) || 0) + Math.max(0, Number(item.qty) || 0));
  }
  const deficits = [...demand].filter(([name, qty]) => qty - (stock.get(name) || 0) > 1e-9).map(([name]) => name);
  return [...new Set([...manual, ...deficits])];
}
function getRestockAmount(name, dishes, foods) {
  const demand = dishes.reduce((sum, dish) => sum + (dish.items || []).filter(item => item.food === name).reduce((n, item) => n + Math.max(0, Number(item.qty) || 0), 0), 0);
  const stock = Math.max(0, Number(foods.find(food => food.name === name)?.qty) || 0);
  return demand > 0 ? Math.max(0, Math.round((demand - stock) * 100) / 100) : 1;
}

module.exports = { allocateInventory, getPhysicalStock, getFridgeFoods, getAvailableStock, getDishShortages, consumeDish, getShoppingNeeds, getRestockAmount };

